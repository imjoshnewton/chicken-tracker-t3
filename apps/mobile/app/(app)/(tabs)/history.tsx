import type { DateOnly } from "@flocknerd/shared";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useReducer, useRef, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AddFlockModal from "../../../components/AddFlockModal";
import { HistoryRow } from "../../../components/history/HistoryRow";
import { MonthStrip } from "../../../components/history/MonthStrip";
import { WeekSection } from "../../../components/history/WeekSection";
import { fontFamily } from "../../../constants/theme";
import { FlockSwitcherSheet } from "../../../components/sheets/FlockSwitcherSheet";
import {
  ScreenColumn,
  ScreenHeader,
  SegmentedControl,
  StateCard,
  PrimaryButton,
  useTabBarInset,
  type SheetHandle,
} from "../../../components/ui";
import { useHistoryFeed } from "../../../hooks/useHistoryFeed";
import { useTodayOnFocus } from "../../../hooks/useToday";
import {
  entryKey,
  historyRowView,
  monthStrip,
  monthStripValues,
  type HistoryEntry,
  type HistoryFilter,
  type WeekGroup,
} from "../../../lib/history";
import { createDeleteRunner, isAlreadyDeleted } from "../../../lib/historyFeed";
import { refreshAfterExpense, refreshAfterLog } from "../../../lib/refresh";
import { showErrorToast } from "../../../lib/toast";
import { trpc } from "../../../lib/trpc";
import { useCurrentFlock } from "../../../providers/CurrentFlockProvider";
import { useTheme } from "../../../providers/ThemeProvider";

const FILTER_OPTIONS: { value: HistoryFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "eggs", label: "Eggs" },
  { value: "expenses", label: "Expenses" },
];

const EMPTY_COPY: Record<HistoryFilter, string> = {
  all: "Nothing logged yet",
  eggs: "No egg logs yet",
  expenses: "No expenses yet",
};

/** What a delete acts on, captured when the row is confirmed. */
type DeleteTarget = { key: string; kind: "egg" | "expense"; id: string; flockId: string; date: DateOnly };

export default function HistoryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const inset = useTabBarInset();
  const today = useTodayOnFocus();
  const { flockId, flock, flocks, isLoading, error, retry, beginSave } = useCurrentFlock();
  const utils = trpc.useUtils();

  const switcher = useRef<SheetHandle>(null);
  const [showAddFlock, setShowAddFlock] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<HistoryFilter>("all");

  const feed = useHistoryFeed(flockId, filter, today);

  // Derived from today on every render, so the strip moves to the new month at midnight.
  const month = monthStrip(today);
  const monthInput = { flockId: flockId ?? "", from: month.from, to: month.to };
  const enabled = !!flockId;
  const monthTotals = trpc.stats.getDailyTotals.useQuery(monthInput, { enabled });
  const monthExpenses = trpc.stats.getRangeExpenses.useQuery(monthInput, { enabled });
  const breedsQuery = trpc.flocks.getFlockBreeds.useQuery({ flockId: flockId ?? "", includeDeleted: true }, { enabled });
  const strip = monthStripValues(month.label, monthTotals.data, monthExpenses.data);

  // ---------- delete ----------

  const deleteLog = trpc.logs.deleteLog.useMutation();
  const deleteExpense = trpc.expenses.deleteExpense.useMutation();
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const deps = useRef({ deleteLog, deleteExpense, utils, beginSave, markDeleted: feed.markDeleted });
  deps.current = { deleteLog, deleteExpense, utils, beginSave, markDeleted: feed.markDeleted };

  // One runner for the life of the screen: its in-flight set is the synchronous double-tap guard.
  const runner = useRef<ReturnType<typeof createDeleteRunner<DeleteTarget>> | null>(null);
  if (!runner.current) {
    runner.current = createDeleteRunner<DeleteTarget>({
      send: async (t) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        const d = deps.current;
        try {
          await (t.kind === "egg" ? d.deleteLog.mutateAsync({ id: t.id }) : d.deleteExpense.mutateAsync({ id: t.id }));
        } catch (e) {
          // Already gone (e.g. a retry of a delete that had succeeded): the delete is confirmed.
          if (!isAlreadyDeleted(e)) throw e;
        }
      },
      beginSave: () => deps.current.beginSave(),
      onConfirmed: (t) => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        deps.current.markDeleted(t.key, t.flockId);
      },
      refresh: async (t) => {
        const u = deps.current.utils;
        if (t.kind === "egg") {
          const { rest } = await refreshAfterLog(u, t.flockId, t.date);
          await rest;
        } else {
          await refreshAfterExpense(u);
        }
      },
      onError: () => showErrorToast("Couldn't delete. Try again."),
    });
  }

  const onDelete = async (t: DeleteTarget) => {
    const r = runner.current!;
    if (r.inFlight(t.key)) return;
    const running = r.run(t);
    rerender();
    try {
      await running;
    } finally {
      rerender();
    }
  };

  // ---------- refresh ----------

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (!flockId) {
        retry();
        return;
      }
      await Promise.all([feed.refresh(), monthTotals.refetch(), monthExpenses.refetch(), breedsQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const onFlockPress = () => {
    if (flocks.length > 1) switcher.current?.present();
    else if (flockId) router.push(`/(app)/flocks/${flockId}`);
  };

  // ---------- rows ----------

  const breeds = breedsQuery.data ?? [];
  const renderRow = (e: HistoryEntry, last: boolean) => {
    const view = historyRowView(e, breeds);
    const key = entryKey(e);
    // Captured at render: the row's own flock and day, whatever the screen shows by the time it is confirmed.
    const target: DeleteTarget = { key, kind: e.kind, id: e.id, flockId: flockId ?? "", date: e.date };
    return (
      <HistoryRow
        key={key}
        view={view}
        divider={!last}
        deleting={runner.current!.inFlight(key)}
        onDelete={() => {
          if (target.flockId) void onDelete(target);
        }}
      />
    );
  };

  const hasFlock = !isLoading && !error && !!flockId && !!flock;
  // Breed names label egg rows; wait for them unless they failed (rows then show without a breed).
  const breedsPending = breedsQuery.data === undefined && !breedsQuery.isError;

  let state: React.ReactNode = null;
  if (isLoading) {
    state = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading" />
      </View>
    );
  } else if (error) {
    state = <StateCard message="Couldn't load your flocks." actionLabel="Try again" onAction={retry} />;
  } else if (!hasFlock) {
    state = (
      <StateCard
        title="Add your first flock"
        message="Add a flock to keep a history of its eggs and expenses."
        actionLabel="Add a flock"
        onAction={() => setShowAddFlock(true)}
      />
    );
  } else if (feed.groups.length === 0) {
    if (feed.error) {
      state = <StateCard message="Couldn't load your history." actionLabel="Try again" onAction={feed.retry} />;
    } else if (feed.isLoading || breedsPending) {
      state = <StateCard message="Loading history" loading />;
    } else {
      state = <StateCard message={EMPTY_COPY[filter]} />;
    }
  } else if (breedsPending) {
    state = <StateCard message="Loading history" loading />;
  }

  const groups: WeekGroup[] = hasFlock && !state ? feed.groups : [];

  let monthCard: React.ReactNode = null;
  if (hasFlock) {
    const failed = [monthTotals, monthExpenses].filter((q) => q.data === undefined && q.isError && !q.isFetching);
    monthCard =
      failed.length > 0 ? (
        <StateCard
          message={`Couldn't load ${month.label}.`}
          actionLabel="Try again"
          onAction={() => failed.forEach((q) => void q.refetch())}
        />
      ) : (
        <MonthStrip
          label={month.label}
          eggs={strip.eggs}
          spent={strip.spent}
          perDozen={strip.perDozen}
          loading={strip.loading}
          accessibilityLabel={strip.accessibilityLabel}
        />
      );
  }

  const header = (
    <ScreenColumn style={[styles.column, { paddingTop: 28 + top }]}>
      <ScreenHeader
        title="History"
        subtitle={hasFlock ? flock.name : null}
        onSubtitlePress={hasFlock ? onFlockPress : undefined}
        subtitleLabel={hasFlock ? flock.name : undefined}
        right={
          hasFlock ? (
            <SegmentedControl size="fit" accessibilityLabel="Show" options={FILTER_OPTIONS} value={filter} onChange={setFilter} />
          ) : undefined
        }
      />
      {monthCard}
      {state}
    </ScreenColumn>
  );

  const footer =
    groups.length > 0 ? (
      <ScreenColumn style={styles.footer}>
        {feed.loadingMore ? <ActivityIndicator color={colors.primary} accessibilityLabel="Loading more" /> : null}
        {feed.error ? (
          <View style={styles.more}>
            <Text style={[styles.note, { color: colors.textMuted }]}>Couldn't load more</Text>
            <PrimaryButton tone="primary" label="Try again" onPress={feed.retry} />
          </View>
        ) : null}
        <Text style={[styles.note, { color: colors.textMuted }]}>Swipe a row to delete</Text>
      </ScreenColumn>
    ) : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <FlatList
        data={groups}
        keyExtractor={(g) => g.weekStart}
        renderItem={({ item }) => (
          <ScreenColumn style={styles.item}>
            <WeekSection group={item} renderRow={renderRow} />
          </ScreenColumn>
        )}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        onEndReached={feed.onEndReached}
        onEndReachedThreshold={0.5}
        contentContainerStyle={{ paddingBottom: inset.contentPaddingBottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      />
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
  column: { paddingHorizontal: 20, gap: 14, paddingBottom: 14 },
  item: { paddingHorizontal: 20, paddingBottom: 14 },
  center: { paddingVertical: 48, alignItems: "center", justifyContent: "center" },
  footer: { paddingHorizontal: 20, gap: 12, alignItems: "stretch" },
  more: { gap: 8 },
  note: { fontFamily: fontFamily.body, fontSize: 12, textAlign: "center" },
});
