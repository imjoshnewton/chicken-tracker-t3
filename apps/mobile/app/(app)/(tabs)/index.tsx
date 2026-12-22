import { useUser } from "@clerk/clerk-expo";
import { eggsShown, flockBirds, formatDateOnly, type DateOnly } from "@flocknerd/shared";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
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
import EditTaskModal from "../../../components/EditTaskModal";
import { FlockSwitcherSheet } from "../../../components/sheets/FlockSwitcherSheet";
import { LogDetailsSheet } from "../../../components/sheets/LogDetailsSheet";
import { ChoresCard } from "../../../components/today/ChoresCard";
import { CountPadSheet } from "../../../components/today/CountPadSheet";
import { EggHero } from "../../../components/today/EggHero";
import { TodayHeader } from "../../../components/today/TodayHeader";
import { BreedRates } from "../../../components/trends/BreedRates";
import { Column, Columns } from "../../../components/wide/Columns";
import { StatTiles } from "../../../components/wide/StatTiles";
import { waitFor } from "../../../components/wide/waitFor";
import { WideHeader } from "../../../components/wide/WideHeader";
import { WeekCard } from "../../../components/today/WeekCard";
import {
  PillButton,
  ScreenColumn,
  StateCard,
  UndoToast,
  useTabBarInset,
  type SheetHandle,
} from "../../../components/ui";
import { useIsWide } from "../../../hooks/useIsWide";
import { latitudeWaitable, useFlockLatitude, useRefetchFlockLocation } from "../../../hooks/useFlockLatitude";
import { useTodayOnFocus } from "../../../hooks/useToday";
import { choreToggleAction } from "../../../lib/choreRows";
import { logStatus, type JustLogged } from "../../../lib/logStatus";
import { refreshAfterLog, totalsRangeFor } from "../../../lib/refresh";
import { showErrorToast } from "../../../lib/toast";
import {
  buildDailySeries,
  buildWeekChart,
  choresForToday,
  prefillCount,
  seasonNote,
  seasonalTarget,
  sevenDayAverage,
  weekPercent,
  weekTargets,
  withTodayTotal,
  type ChoreTask,
} from "../../../lib/today";
import { breedRateRows, trendStats, trendsSummary, trendsWindow } from "../../../lib/trends";
import { trpc } from "../../../lib/trpc";
import { todaySubtitle, todayTiles } from "../../../lib/wide";
import { useAddSheet } from "../../../providers/AddSheetProvider";
import { useChoreCompletions } from "../../../providers/ChoreCompletionsProvider";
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

  const wide = useIsWide();
  const addSheet = useAddSheet();
  const switcher = useRef<SheetHandle>(null);
  const pad = useRef<SheetHandle>(null);
  const details = useRef<SheetHandle>(null);
  const [showAddFlock, setShowAddFlock] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const utils = trpc.useUtils();
  const totalsQuery = trpc.stats.getDailyTotals.useQuery(
    totalsRangeFor(flockId ?? "", today),
    { enabled: !!flockId },
  );
  const flockQuery = trpc.flocks.getFlock.useQuery({ flockId: flockId ?? "" }, { enabled: !!flockId });
  const latitude = useFlockLatitude(flockId ?? "");
  const refetchLocation = useRefetchFlockLocation(flockId ?? "");
  // Wide only: the 30-day window behind the stat tiles and breed rates (the same reads as Trends).
  const w = trendsWindow("30d", today);
  const wideInput = { flockId: flockId ?? "", from: w.from, to: w.to };
  const wideEnabled = !!flockId && wide;
  const wideTotalsQuery = trpc.stats.getDailyTotals.useQuery(wideInput, { enabled: wideEnabled });
  const expensesQuery = trpc.stats.getRangeExpenses.useQuery(wideInput, { enabled: wideEnabled });
  const ratesQuery = trpc.stats.getBreedRates.useQuery(wideInput, { enabled: wideEnabled });
  const breedsQuery = trpc.flocks.getFlockBreeds.useQuery(
    { flockId: flockId ?? "", includeDeleted: true },
    { enabled: wideEnabled },
  );
  const unreadQuery = trpc.auth.getUserUnreadNotifications.useQuery(undefined, { refetchInterval: 30000 });
  const createLog = trpc.logs.createLog.useMutation();

  // Chores: a tick shows as done at once and commits after the 4-second undo window. The controller is app-wide
  // (ChoreCompletionsProvider), so a pending tick survives navigation; this screen still commits its pending ticks
  // as soon as it loses focus, because the undo toast lives here.
  const { states: choreStates, controller: chores } = useChoreCompletions();
  const [undoFor, setUndoFor] = useState<{ id: string; title: string } | null>(null);
  const [editingTask, setEditingTask] = useState<ChoreTask | null>(null);
  useFocusEffect(useCallback(() => () => chores.flush(), [chores]));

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
  // The save in flight, if any. Each save holds its own token, so a finishing save never clears a newer one.
  const inFlight = useRef<object | null>(null);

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
    const token = {};
    inFlight.current = token;
    setLogging(true);
    const release = beginSave();
    let ok = false;
    try {
      try {
        await createLog.mutateAsync({ flockId: captured.flockId, date: captured.date, count: captured.count });
        ok = true;
      } catch {
        showErrorToast("Couldn't log eggs. Try again.");
        return;
      }
      // A fresh read of the day's totals (any read started before the save is cancelled first); success shows
      // as soon as it is done. The rest of the refresh never rejects and is covered by the save lock only.
      const { refreshed, rest } = await refreshAfterLog(utils, captured.flockId, captured.date);
      recordLogged(captured, refreshed);
      if (inFlight.current === token) {
        inFlight.current = null;
        setLogging(false);
      }
      await rest;
    } finally {
      if (inFlight.current === token) {
        inFlight.current = null;
        setLogging(false);
      }
      release(ok ? "ok" : "failed");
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
      await Promise.all([
        totalsQuery.refetch(),
        flockQuery.refetch(),
        unreadQuery.refetch(),
        refetchLocation(),
        ...(wide
          ? [wideTotalsQuery.refetch(), expensesQuery.refetch(), ratesQuery.refetch(), breedsQuery.refetch()]
          : []),
      ]);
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

  const liveBreeds = useMemo(
    () => (flockQuery.data ? flockQuery.data.breeds.filter((b) => !b.deleted) : null),
    [flockQuery.data],
  );
  const target = liveBreeds && latitude !== null ? seasonalTarget(liveBreeds, today, latitude) : null;

  // Same today values as the hero: the saved (or held) total once logged, the draft as a pending bar before.
  const weekSeries = useMemo(
    () => (series ? withTodayTotal(series, todayTotal, todayHasLogs) : null),
    [series, todayTotal, todayHasLogs],
  );
  // One target per shown day, so the chart, the percent and the note follow the season.
  const targets =
    weekSeries && liveBreeds && latitude !== null
      ? weekTargets(liveBreeds, weekSeries.slice(-7).map((d) => d.date), latitude)
      : null;
  const weekBars = weekSeries && targets ? buildWeekChart(weekSeries, count, Math.max(...targets)) : null;
  const weekPct = weekSeries && targets ? weekPercent(weekSeries, targets) : null;
  const weekNote = latitude !== null && target !== null && target > 0 ? seasonNote(today, latitude) : null;

  const detailBreeds = (flockQuery.data?.breeds ?? []).filter((b) => !b.deleted);
  const dayTotal = (date: DateOnly) =>
    date === today ? todayTotal : (series?.find((r) => r.date === date)?.total ?? 0);

  const wideBirds = breedsQuery.data ? flockBirds(breedsQuery.data.filter((b) => !b.deleted)) : null;

  const errorCard = (message: string, onRetry: () => void) => (
    <StateCard message={message} actionLabel="Try again" onAction={onRetry} />
  );

  const hasWideFlock = !isLoading && !error && !!flockId && !!flock;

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
      <StateCard
        title="Add your first flock"
        message="Add a flock to start logging eggs and chores."
        actionLabel="Add a flock"
        actionTone="action"
        onAction={() => setShowAddFlock(true)}
      />
    );
  } else {
    const hero = series ? (
      <EggHero
        count={count}
        eggs={eggsShown({ todayTotal, count })}
        justLogged={justLogged !== null}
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
    );
    if (!wide) {
      body = (
        <>
          {hero}
          {flockQuery.data ? (
            <ChoresCard items={choreItems} states={choreStates} onToggle={onToggleChore} onOpen={onOpenChore} />
          ) : flockQuery.isError ? (
            errorCard("Couldn't load chores.", () => void flockQuery.refetch())
          ) : null}
          {weekBars && flockQuery.data ? <WeekCard bars={weekBars} percent={weekPct} note={weekNote} /> : null}
        </>
      );
    } else {
      const choresCard = waitFor([flockQuery], "chores") ?? (
        <ChoresCard items={choreItems} states={choreStates} onToggle={onToggleChore} onOpen={onOpenChore} />
      );
      const week =
        waitFor([totalsQuery, flockQuery, latitudeWaitable(latitude)], "this week") ??
        (weekBars ? <WeekCard bars={weekBars} percent={weekPct} note={weekNote} /> : null);

      const statsWait = waitFor([wideTotalsQuery, expensesQuery, breedsQuery], "stats");
      const wideTotals = wideTotalsQuery.data as { date: DateOnly; total: number }[] | undefined;
      const stats =
        statsWait ??
        (wideTotals && expensesQuery.data && wideBirds !== null ? (
          <StatTiles tiles={todayTiles(trendStats(trendsSummary(wideTotals, w), expensesQuery.data, wideBirds))} />
        ) : null);

      const ratesWait = waitFor([ratesQuery, breedsQuery], "eggs by breed");
      const rates =
        ratesWait ??
        (ratesQuery.data && breedsQuery.data ? (
          <BreedRates rows={breedRateRows(ratesQuery.data, breedsQuery.data, w.days)} />
        ) : null);

      body = (
        <>
          <WideHeader
            subtitle={todaySubtitle(today, wideBirds ?? 0)}
            title={flock.name}
            actions={
              <>
                <PillButton tone="surface" label="Add chore" onPress={() => addSheet.open({ segment: "chore" })} />
                <PillButton tone="surface" label="Add expense" onPress={() => addSheet.open({ segment: "expense" })} />
              </>
            }
          />
          <Columns>
            <Column basis={340}>
              {hero}
              {choresCard}
            </Column>
            <Column basis={440} grow={1.5}>
              {week}
              {stats}
              {rates}
            </Column>
          </Columns>
        </>
      );
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: inset.contentPaddingBottom }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
      >
        <ScreenColumn style={[styles.column, wide && styles.columnWide, { paddingTop: 24 + top }]}>
          {/* Outside the flock-dependent content, so Settings (and sign out) is reachable with no flock or a failed load. */}
          {!wide ? (
            <TodayHeader
              today={today}
              flockName={!isLoading && !error && flockId && flock ? flock.name : null}
              unreadCount={unreadQuery.data?.length ?? 0}
              initial={initial || null}
              onFlockPress={onFlockPress}
              onBellPress={() => router.push("/(app)/notifications")}
              onAvatarPress={() => router.push("/(app)/settings")}
            />
          ) : hasWideFlock ? null : (
            <WideHeader title="Today" />
          )}
          {body}
        </ScreenColumn>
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
  columnWide: { gap: 20 },
  center: { paddingVertical: 48, alignItems: "center", justifyContent: "center" },
});
