import { useUser } from "@clerk/clerk-expo";
import { addDaysDateOnly, dailyTarget, formatDateOnly, type DateOnly } from "@flocknerd/shared";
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
import { LogDetailsSheet } from "../../../components/sheets/LogDetailsSheet";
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
  const { flockId, flock, flocks, isLoading, error, retry, beginSave, saving } = useCurrentFlock();

  const switcher = useRef<SheetHandle>(null);
  const pad = useRef<SheetHandle>(null);
  const details = useRef<SheetHandle>(null);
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
  // A log the server confirmed but whose refresh failed: the hero keeps showing it as logged until a later
  // successful fetch of the daily totals (dataUpdatedAt past `at`) supersedes it.
  const [unrefreshed, setUnrefreshed] = useState<{ key: string; totalAfter: number; at: number } | null>(null);

  // The hero draft belongs to one flock and one day. It is filled once per key, when that key's totals arrive.
  const key = flockId ? `${flockId}|${today}` : null;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [justLogged, setJustLogged] = useState<JustLogged | null>(null);
  const [logging, setLogging] = useState(false);
  const inFlight = useRef(false);

  const todayRow = series?.[series.length - 1] ?? null;
  const held = unrefreshed && unrefreshed.key === key && totalsQuery.dataUpdatedAt <= unrefreshed.at ? unrefreshed : null;
  const todayTotal = Math.max(todayRow?.total ?? 0, held?.totalAfter ?? 0);
  const todayHasLogs = (todayRow?.hasLogs ?? false) || !!held;

  if (key && series && draft?.key !== key) {
    setDraft({ key, count: todayHasLogs ? 0 : prefillCount(series) });
    // A "Logged just now" from an earlier visit to this flock or day must not come back.
    setJustLogged(null);
  }
  const count = draft && draft.key === key ? draft.count : 0;

  const setCount = useCallback(
    (n: number) => {
      if (!key || inFlight.current) return;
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

  // Shared by the hero's Log button and the details sheet once the server has confirmed a log for `c`.
  const recordLogged = (c: { flockId: string; date: DateOnly; count: number; totalBefore: number }, refreshed: boolean) => {
    const totalAfter = c.totalBefore + c.count;
    if (!refreshed) setUnrefreshed({ key: `${c.flockId}|${c.date}`, totalAfter, at: Date.now() });
    setJustLogged({ flockId: c.flockId, date: c.date, count: c.count, totalAfter });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    AccessibilityInfo.announceForAccessibility(`Logged ${c.count} ${c.count === 1 ? "egg" : "eggs"}`);
    if (!refreshed) showErrorToast("Saved. Couldn't refresh.");
  };

  const onLog = async () => {
    if (inFlight.current || !flockId || !key || !series || status.buttonDisabled) return;
    // The target is captured now; the result applies only to it.
    const captured = { key, flockId, date: today, count, totalBefore: todayTotal };
    const totalsInput = {
      flockId: captured.flockId,
      from: addDaysDateOnly(captured.date, -7),
      to: addDaysDateOnly(captured.date, 1),
    };
    inFlight.current = true;
    setLogging(true);
    const release = beginSave();
    try {
      try {
        await createLog.mutateAsync({ flockId: captured.flockId, date: captured.date, count: captured.count });
      } catch {
        showErrorToast("Couldn't log eggs. Try again.");
        return;
      }
      let refreshed = true;
      try {
        // fetch (unlike invalidate) rejects when the refetch fails.
        await utils.stats.getDailyTotals.fetch(totalsInput, { staleTime: 0 });
      } catch {
        refreshed = false;
      }
      recordLogged(captured, refreshed);
      // Not awaited: the save is done, so the lock and the hero are released now.
      void Promise.all([
        utils.stats.getDailyTotals.invalidate(),
        utils.stats.getStats.invalidate(),
        utils.flocks.getFlock.invalidate(),
        utils.logs.getLogs.invalidate(),
        utils.logs.getLogsByFlock.invalidate(),
      ]).catch(() => {
        // The log is saved; stale queries refresh on their next fetch.
      });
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

  const target = flockQuery.data ? dailyTarget(flockQuery.data.breeds.filter((b) => !b.deleted)) : null;

  const detailBreeds = (flockQuery.data?.breeds ?? []).filter((b) => !b.deleted);
  const dayTotal = (date: DateOnly) =>
    date === today ? todayTotal : (series?.find((r) => r.date === date)?.total ?? 0);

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
            logging={logging || saving}
            onAddDetails={() => {
              if (!inFlight.current) details.current?.present();
            }}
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
      {flockId && flock ? (
        <LogDetailsSheet
          ref={details}
          today={today}
          flockId={flockId}
          initialCount={count}
          breeds={detailBreeds}
          dayTotal={dayTotal}
          onLogged={(c, refreshed) => {
            if (c.date === today && c.flockId === flockId) {
              recordLogged(c, refreshed);
              return;
            }
            // A log for another day or flock doesn't change today's hero; confirm it another way.
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            AccessibilityInfo.announceForAccessibility(
              `Logged ${c.count} ${c.count === 1 ? "egg" : "eggs"} for ${formatDateOnly(c.date, "EEE, MMM d")}`,
            );
          }}
        />
      ) : null}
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
