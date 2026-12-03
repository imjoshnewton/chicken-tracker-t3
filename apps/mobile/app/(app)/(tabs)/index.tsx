import { useUser } from "@clerk/clerk-expo";
import { addDaysDateOnly, dailyTarget, formatDateOnly, utcTimestamp, type DateOnly } from "@flocknerd/shared";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AddFlockModal from "../../../components/AddFlockModal";
import EditTaskModal from "../../../components/EditTaskModal";
import { FlockSwitcherSheet } from "../../../components/sheets/FlockSwitcherSheet";
import { LogDetailsSheet } from "../../../components/sheets/LogDetailsSheet";
import { ChoresCard } from "../../../components/today/ChoresCard";
import { CountPadSheet } from "../../../components/today/CountPadSheet";
import { EggHero } from "../../../components/today/EggHero";
import { TodayHeader } from "../../../components/today/TodayHeader";
import { WeekCard } from "../../../components/today/WeekCard";
import {
  Card,
  PrimaryButton,
  ScreenColumn,
  UndoToast,
  useTabBarInset,
  type SheetHandle,
} from "../../../components/ui";
import { useTodayOnFocus } from "../../../hooks/useToday";
import { createChoreCompletions, type ChoreCompletion, type CompletionState } from "../../../lib/choreCompletions";
import { choreToggleAction, idsToSettle, withTaskCompleted } from "../../../lib/choreRows";
import { logStatus, type JustLogged } from "../../../lib/logStatus";
import { showErrorToast } from "../../../lib/toast";
import {
  buildDailySeries,
  buildWeekChart,
  choresForToday,
  notQueryFor,
  prefillCount,
  sevenDayAverage,
  weekPercent,
  withTodayTotal,
  type ChoreTask,
} from "../../../lib/today";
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
  const markComplete = trpc.tasks.markComplete.useMutation();

  // Chores: a tick shows as done at once and commits after the 4-second undo window (or sooner, when the
  // screen loses focus, unmounts or the app goes to the background).
  const [choreStates, setChoreStates] = useState<Record<string, CompletionState>>({});
  const [undoFor, setUndoFor] = useState<{ id: string; title: string } | null>(null);
  const [editingTask, setEditingTask] = useState<ChoreTask | null>(null);
  // Completions whose request resolved (id -> flock id), waiting for the refreshed list before they settle.
  const committed = useRef(new Map<string, string>());
  const [committedTick, setCommittedTick] = useState(0);
  const commitChore = useRef<(c: ChoreCompletion) => Promise<void>>(async () => {});
  commitChore.current = async (c) => {
    const release = beginSave();
    try {
      let saved: { completedAt: string | null } | undefined;
      try {
        saved = await markComplete.mutateAsync({ id: c.id, recurrence: c.recurrence });
      } catch (e) {
        showErrorToast("Couldn't update the chore.");
        throw e;
      }
      // The saved result goes straight into the cached list, so the chore settles without waiting for a refetch.
      const completedAt = saved?.completedAt ?? utcTimestamp(new Date());
      utils.flocks.getFlock.setData({ flockId: c.flockId }, (old) => withTaskCompleted(old, c.id, completedAt));
      committed.current.set(c.id, c.flockId);
      setCommittedTick((n) => n + 1);
      // Not awaited: the save is done, so the lock isn't held through the refetch (and its retries).
      void utils.flocks.getFlock.invalidate().catch(() => {});
    } finally {
      release();
    }
  };
  const choresRef = useRef<ReturnType<typeof createChoreCompletions> | null>(null);
  if (!choresRef.current) {
    choresRef.current = createChoreCompletions({
      schedule: (fn, ms) => setTimeout(fn, ms),
      cancel: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      delayMs: 4000,
      commit: (c) => commitChore.current(c),
      onChange: setChoreStates,
    });
  }
  const chores = choresRef.current;

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") chores.flush();
    });
    return () => {
      sub.remove();
      chores.flush();
    };
  }, [chores]);
  useFocusEffect(useCallback(() => () => chores.flush(), [chores]));
  // A switch to another flock commits the previous flock's pending ticks, so their toast doesn't linger.
  useEffect(() => () => chores.flush(), [chores, flockId]);

  // A saving chore settles only after its request resolved and the refreshed list shows it completed.
  useEffect(() => {
    for (const id of idsToSettle(committed.current, choreStates, flockId, flockQuery.data?.tasks)) {
      if (chores.state(id) === "saving") chores.settle(id);
      committed.current.delete(id);
    }
  }, [chores, choreStates, committedTick, flockId, flockQuery.data]);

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
    const loggedKey = `${c.flockId}|${c.date}`;
    if (!refreshed) setUnrefreshed({ key: loggedKey, totalAfter, at: Date.now() });
    setJustLogged({ flockId: c.flockId, date: c.date, count: c.count, totalAfter });
    // The draft starts again from 0, so one + after "Logged 7 eggs" means "Add 1 more", not "Add 8 more". The
    // hero shows the logged count (status.heroCount) while "Logged just now" is up.
    setDraft((d) => (d && d.key === loggedKey ? { key: loggedKey, count: 0 } : d));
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
      // Not awaited: the save is done, so the lock and the hero are released now. The range just fetched is
      // skipped (other ranges still refresh); after a failed fetch everything is invalidated so it retries.
      void Promise.all([
        utils.stats.getDailyTotals.invalidate(undefined, refreshed ? { predicate: notQueryFor(totalsInput) } : undefined),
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

  const choreItems = useMemo(
    () => (flockQuery.data ? choresForToday(flockQuery.data.tasks, today) : []),
    [flockQuery.data, today],
  );

  const onToggleChore = (task: ChoreTask) => {
    const item = choreItems.find((i) => i.task.id === task.id);
    if (!item || !flockId) return;
    const action = choreToggleAction(item, chores.state(task.id));
    if (action === "undo") {
      chores.undo(task.id);
      return;
    }
    if (action !== "tick") return;
    chores.tick({ id: task.id, flockId, recurrence: task.recurrence ?? "" });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setUndoFor({ id: task.id, title: task.title });
  };

  const onOpenChore = (task: ChoreTask) => {
    // A pending completion would be overwritten by the form's `completed: false`.
    if (chores.state(task.id)) return;
    setEditingTask(task);
  };

  const undoVisible = !!undoFor && choreStates[undoFor.id] === "undoable";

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

  // Same today values as the hero: the saved (or held) total once logged, the draft as a pending bar before.
  const weekSeries = useMemo(
    () => (series ? withTodayTotal(series, todayTotal, todayHasLogs) : null),
    [series, todayTotal, todayHasLogs],
  );
  const weekBars = weekSeries ? buildWeekChart(weekSeries, count, target ?? 0) : null;
  const weekPct = weekSeries ? weekPercent(weekSeries, target ?? 0) : null;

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
            logging={logging}
            // Another save (a chore, an edit, a delete) holds the app-wide lock: disabled, no spinner.
            locked={saving && !logging}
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
        {flockQuery.data ? (
          <ChoresCard items={choreItems} states={choreStates} onToggle={onToggleChore} onOpen={onOpenChore} />
        ) : flockQuery.isError ? (
          errorCard("Couldn't load chores.", () => void flockQuery.refetch())
        ) : null}
        {weekBars && flockQuery.data ? <WeekCard bars={weekBars} percent={weekPct} /> : null}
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
      <EditTaskModal visible={!!editingTask} onClose={() => setEditingTask(null)} task={editingTask} />
      <UndoToast
        visible={undoVisible}
        message={undoFor ? `${undoFor.title} done` : ""}
        onUndo={() => {
          if (undoFor) chores.undo(undoFor.id);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: 20, gap: 12 },
  center: { paddingVertical: 48, alignItems: "center", justifyContent: "center" },
  messageCard: { gap: 12 },
});
