import { useUser } from "@clerk/clerk-expo";
import { addDaysDateOnly, dailyTarget, type DateOnly } from "@flocknerd/shared";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AddFlockModal from "../../../components/AddFlockModal";
import { FlockSwitcherSheet } from "../../../components/sheets/FlockSwitcherSheet";
import { CountPadSheet } from "../../../components/today/CountPadSheet";
import { EggHero } from "../../../components/today/EggHero";
import { TodayHeader } from "../../../components/today/TodayHeader";
import { Card, PrimaryButton, ScreenColumn, useTabBarInset, type SheetHandle } from "../../../components/ui";
import { useTodayOnFocus } from "../../../hooks/useToday";
import { logStatus, type JustLogged } from "../../../lib/logStatus";
import { showErrorToast } from "../../../lib/toast";
import { buildDailySeries, prefillCount, sevenDayAverage } from "../../../lib/today";
import { trpc } from "../../../lib/trpc";
import { useCurrentFlock } from "../../../providers/CurrentFlockProvider";
import { useTheme } from "../../../providers/ThemeProvider";

type Draft = { key: string; count: number };

export default function TodayScreen() {
  const { colors, type } = useTheme();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const inset = useTabBarInset();
  const { user } = useUser();
  const today = useTodayOnFocus();
  const { flockId, flock, flocks, isLoading, error, retry, beginSave } = useCurrentFlock();

  const switcher = useRef<SheetHandle>(null);
  const pad = useRef<SheetHandle>(null);
  const [showAddFlock, setShowAddFlock] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const utils = trpc.useUtils();
  const totalsQuery = trpc.stats.getDailyTotals.useQuery(
    { flockId: flockId ?? "", from: addDaysDateOnly(today, -7), to: addDaysDateOnly(today, 1) },
    { enabled: !!flockId },
  );
  const flockQuery = trpc.flocks.getFlock.useQuery({ flockId: flockId ?? "" }, { enabled: !!flockId });
  const unreadQuery = trpc.auth.getUserUnreadNotifications.useQuery(undefined, { refetchInterval: 30000 });
  const createLog = trpc.logs.createLog.useMutation();

  const series = useMemo(
    () => (totalsQuery.data ? buildDailySeries(totalsQuery.data as { date: DateOnly; total: number }[], today, 8) : null),
    [totalsQuery.data, today],
  );
  const todayRow = series?.[series.length - 1] ?? null;
  const todayTotal = todayRow?.total ?? 0;
  const todayHasLogs = todayRow?.hasLogs ?? false;

  // The hero draft belongs to one flock and one day. It is filled once per key, when that key's totals arrive.
  const key = flockId ? `${flockId}|${today}` : null;
  const [draft, setDraft] = useState<Draft | null>(null);
  if (key && series && draft?.key !== key) {
    setDraft({ key, count: todayHasLogs ? 0 : prefillCount(series) });
  }
  const count = draft && draft.key === key ? draft.count : 0;

  const [justLogged, setJustLogged] = useState<JustLogged | null>(null);
  const [logging, setLogging] = useState(false);
  const inFlight = useRef(false);

  const setCount = useCallback(
    (n: number) => {
      if (!key) return;
      const next = Math.max(0, Math.min(999, Math.round(n)));
      setDraft({ key, count: next });
      setJustLogged(null);
      AccessibilityInfo.announceForAccessibility(`${next} ${next === 1 ? "egg" : "eggs"}`);
    },
    [key],
  );

  const status = logStatus({
    flockId: flockId ?? "",
    today,
    todayTotal,
    todayHasLogs,
    count,
    justLogged,
  });

  const onLog = async () => {
    if (inFlight.current || !flockId || !series || status.buttonDisabled) return;
    // The target is captured now; the result applies only to it.
    const captured = { flockId, date: today, count, totalBefore: todayTotal };
    inFlight.current = true;
    setLogging(true);
    const release = beginSave();
    try {
      await createLog.mutateAsync({ flockId: captured.flockId, date: captured.date, count: captured.count });
      await utils.stats.getDailyTotals.invalidate();
      setJustLogged({
        flockId: captured.flockId,
        date: captured.date,
        count: captured.count,
        totalAfter: captured.totalBefore + captured.count,
      });
      setLogging(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      AccessibilityInfo.announceForAccessibility(
        `Logged ${captured.count} ${captured.count === 1 ? "egg" : "eggs"}`,
      );
      await Promise.all([
        utils.stats.getStats.invalidate(),
        utils.flocks.getFlock.invalidate(),
        utils.logs.getLogs.invalidate(),
        utils.logs.getLogsByFlock.invalidate(),
      ]);
    } catch {
      showErrorToast("Couldn't log eggs. Try again.");
    } finally {
      inFlight.current = false;
      setLogging(false);
      release();
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (!flockId) {
        retry();
        return;
      }
      await Promise.all([totalsQuery.refetch(), flockQuery.refetch(), unreadQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const onFlockPress = () => {
    if (flocks.length > 1) switcher.current?.present();
    else if (flockId) router.push(`/(app)/flocks/${flockId}`);
  };

  const initial = (user?.firstName ?? user?.username ?? user?.primaryEmailAddress?.emailAddress ?? "")
    .trim()
    .charAt(0)
    .toUpperCase();

  const target = dailyTarget(
    ((flockQuery.data?.breeds ?? []) as { count: number; averageProduction: number; deleted?: unknown }[]).filter(
      (b) => !b.deleted,
    ),
  );

  const errorCard = (message: string, onRetry: () => void) => (
    <Card style={styles.messageCard}>
      <Text style={[type.body, { color: colors.text }]}>{message}</Text>
      <PrimaryButton tone="primary" label="Try again" onPress={onRetry} />
    </Card>
  );

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading" />
      </View>
    );
  } else if (error) {
    body = errorCard("Couldn't load your flocks.", retry);
  } else if (!flockId || !flock) {
    body = (
      <Card style={styles.messageCard}>
        <Text style={[type.section, { color: colors.primary }]} accessibilityRole="header">
          Add your first flock
        </Text>
        <Text style={[type.body, { color: colors.textMuted }]}>
          Add a flock to start logging eggs and chores.
        </Text>
        <PrimaryButton label="Add a flock" onPress={() => setShowAddFlock(true)} />
      </Card>
    );
  } else {
    body = (
      <>
        <TodayHeader
          today={today}
          flockName={flock.name}
          unreadCount={unreadQuery.data?.length ?? 0}
          initial={initial || null}
          onFlockPress={onFlockPress}
          onBellPress={() => router.push("/(app)/notifications")}
          onAvatarPress={() => router.navigate("/(app)/(tabs)/settings")}
        />
        {series ? (
          <EggHero
            count={count}
            onChange={setCount}
            onOpenPad={() => pad.current?.present()}
            readouts={{
              yesterday: series[series.length - 2]?.total ?? 0,
              average: sevenDayAverage(series),
              target,
            }}
            status={status}
            onLog={onLog}
            logging={logging}
            onAddDetails={() => {}}
          />
        ) : totalsQuery.isError ? (
          errorCard("Couldn't load today's eggs.", () => void totalsQuery.refetch())
        ) : (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading" />
          </View>
        )}
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: inset.contentPaddingBottom }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
      >
        <ScreenColumn style={[styles.column, { paddingTop: 24 + top }]}>{body}</ScreenColumn>
      </ScrollView>
      <CountPadSheet ref={pad} value={count} onSubmit={setCount} />
      <FlockSwitcherSheet
        ref={switcher}
        onOpenFlock={(id) => router.push(`/(app)/flocks/${id}`)}
        onAddFlock={() => setShowAddFlock(true)}
      />
      <AddFlockModal visible={showAddFlock} onClose={() => setShowAddFlock(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: 20, gap: 12 },
  center: { paddingVertical: 48, alignItems: "center", justifyContent: "center" },
  messageCard: { gap: 12 },
});
