import type { DateOnly } from "@flocknerd/shared";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useReducer, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AddFlockModal from "../../../components/AddFlockModal";
import { HistoryRow } from "../../../components/history/HistoryRow";
import { HistoryTableHeader, HistoryTableRow } from "../../../components/history/HistoryTableRow";
import { MonthStrip } from "../../../components/history/MonthStrip";
import { WeekSection } from "../../../components/history/WeekSection";
import { waitFor } from "../../../components/wide/waitFor";
import { WideHeader } from "../../../components/wide/WideHeader";
import { fontFamily } from "../../../constants/theme";
import { EditLogSheet, type EditLogSheetHandle } from "../../../components/sheets/EditLogSheet";
import { FlockSwitcherSheet } from "../../../components/sheets/FlockSwitcherSheet";
import {
  ScreenColumn,
  ScreenHeader,
  SegmentedControl,
  StateCard,
  StatStrip,
  PrimaryButton,
  useTabBarInset,
  type SheetHandle,
} from "../../../components/ui";
import { useHistoryFeed } from "../../../hooks/useHistoryFeed";
import { useIsWide } from "../../../hooks/useIsWide";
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
import { pendingHistoryEdits } from "../../../lib/historyEdits";
import { createDeleteRunner, isAlreadyDeleted } from "../../../lib/historyFeed";
import { flatHistoryRows, historyTableLayout } from "../../../lib/historyTable";
import { SIDEBAR_WIDTH } from "../../../lib/layout";
import { refreshAfterExpense, refreshAfterLog } from "../../../lib/refresh";
import { showErrorToast } from "../../../lib/toast";
import { trpc } from "../../../lib/trpc";
import { historyEmptyMessage, historyTableRow, monthStripCells } from "../../../lib/wide";
import { useAddSheet } from "../../../providers/AddSheetProvider";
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

/** The list's items: week sections on phones, flat table rows on wide screens. */
type ListItem = { type: "week"; group: WeekGroup } | { type: "row"; entry: HistoryEntry; last: boolean };

export default function HistoryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const inset = useTabBarInset();
  const wide = useIsWide();
  const { width, fontScale } = useWindowDimensions();
  // The table's own measured width; until it is measured, a guess from the window (the frame beside the sidebar).
  const [tableWidth, setTableWidth] = useState<number | null>(null);
  const tableLayout = historyTableLayout(tableWidth ?? width - SIDEBAR_WIDTH - 64, fontScale);
  const today = useTodayOnFocus();
  const { flockId, flock, flocks, isLoading, error, retry, beginSave } = useCurrentFlock();
  const utils = trpc.useUtils();

  const switcher = useRef<SheetHandle>(null);
  const editLogSheet = useRef<EditLogSheetHandle>(null);
  const { editExpense, expenseEditBusy } = useAddSheet();
  // True while an egg-log edit is saving and until History's refresh after it settles.
  const [logEditBusy, setLogEditBusy] = useState(false);
  // Re-renders when an edited row is marked as awaiting History's re-read, or released.
  useSyncExternalStore(pendingHistoryEdits.subscribe, pendingHistoryEdits.version);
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
  // Captured at render: the row's own flock and day, whatever the screen shows by the time it is confirmed.
  const deleteTarget = (e: HistoryEntry): DeleteTarget => ({
    key: entryKey(e),
    kind: e.kind,
    id: e.id,
    flockId: flockId ?? "",
    date: e.date,
  });
  // Also captured at render: the entry as shown, in the flock it belongs to.
  const editTarget = (e: HistoryEntry) => ({ ...e, flockId: flockId ?? "" });
  // An edit just saved leaves these rows stale until its refresh lands; reopening one could write old values back.
  // After a failed refresh only the edited row stays off, until History re-reads it.
  const editBusy = (e: HistoryEntry) =>
    (e.kind === "egg" ? logEditBusy : expenseEditBusy) || pendingHistoryEdits.isPending(e.kind, e.id);
  const onEdit = (e: ReturnType<typeof editTarget>) => {
    if (!e.flockId || runner.current!.inFlight(entryKey(e)) || editBusy(e)) return;
    if (e.kind === "egg") {
      const { kind: _kind, ...log } = e;
      editLogSheet.current?.present(log);
    } else {
      const { kind: _kind, ...expense } = e;
      editExpense(expense);
    }
  };

  const renderRow = (e: HistoryEntry, last: boolean) => {
    const view = historyRowView(e, breeds);
    const key = entryKey(e);
    const target = deleteTarget(e);
    const edit = editTarget(e);
    return (
      <HistoryRow
        key={key}
        view={view}
        divider={!last}
        deleting={runner.current!.inFlight(key)}
        editBusy={editBusy(e)}
        onDelete={() => {
          if (target.flockId) void onDelete(target);
        }}
        onEdit={() => onEdit(edit)}
      />
    );
  };

  const renderTableRow = (e: HistoryEntry, last: boolean) => {
    const target = deleteTarget(e);
    const edit = editTarget(e);
    return (
      <HistoryTableRow
        row={historyTableRow(e, breeds)}
        layout={tableLayout}
        last={last}
        deleting={runner.current!.inFlight(target.key)}
        editBusy={editBusy(e)}
        onDelete={() => {
          if (target.flockId) void onDelete(target);
        }}
        onEdit={() => onEdit(edit)}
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
      state = <StateCard message={wide ? historyEmptyMessage(filter) : EMPTY_COPY[filter]} />;
    }
  } else if (breedsPending) {
    state = <StateCard message="Loading history" loading />;
  }

  const groups: WeekGroup[] = hasFlock && !state ? feed.groups : [];

  let monthCard: React.ReactNode = null;
  if (hasFlock && wide) {
    monthCard = waitFor([monthTotals, monthExpenses], month.label) ?? (
      <StatStrip variant="card" items={monthStripCells(today, monthTotals.data, monthExpenses.data)} />
    );
  } else if (hasFlock) {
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

  const filterControl = hasFlock ? (
    <SegmentedControl size="fit" accessibilityLabel="Show" options={FILTER_OPTIONS} value={filter} onChange={setFilter} />
  ) : undefined;

  const header = wide ? (
    <ScreenColumn style={[styles.column, styles.columnWide, { paddingTop: 28 + top }]}>
      <WideHeader title="History" subtitle={hasFlock ? flock.name : null} actions={filterControl} />
      {monthCard}
      {state}
      {groups.length > 0 ? (
        <View onLayout={(e) => setTableWidth(e.nativeEvent.layout.width)}>
          <HistoryTableHeader layout={tableLayout} />
        </View>
      ) : null}
    </ScreenColumn>
  ) : (
    <ScreenColumn style={[styles.column, { paddingTop: 28 + top }]}>
      <ScreenHeader
        title="History"
        subtitle={hasFlock ? flock.name : null}
        onSubtitlePress={hasFlock ? onFlockPress : undefined}
        subtitleLabel={hasFlock ? flock.name : undefined}
        right={filterControl}
      />
      {monthCard}
      {state}
    </ScreenColumn>
  );

  const footer =
    groups.length > 0 ? (
      <ScreenColumn style={[styles.footer, wide && styles.footerWide]}>
        {feed.loadingMore ? <ActivityIndicator color={colors.primary} accessibilityLabel="Loading more" /> : null}
        {feed.error ? (
          <View style={styles.more}>
            <Text style={[styles.note, { color: colors.textMuted }]}>Couldn't load more</Text>
            <PrimaryButton tone="primary" label="Try again" onPress={feed.retry} />
          </View>
        ) : null}
        {wide ? null : <Text style={[styles.note, { color: colors.textMuted }]}>Swipe a row to edit or delete</Text>}
      </ScreenColumn>
    ) : null;

  // Same FlatList on both layouts, so switching keeps its scroll position, the filter and the loaded pages.
  const rows = wide ? flatHistoryRows(groups) : [];
  const items: ListItem[] = wide
    ? rows.map((entry, i) => ({ type: "row", entry, last: i === rows.length - 1 }))
    : groups.map((group) => ({ type: "week", group }));

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <FlatList
        data={items}
        keyExtractor={(item) => (item.type === "week" ? item.group.weekStart : entryKey(item.entry))}
        renderItem={({ item }) =>
          item.type === "week" ? (
            <ScreenColumn style={styles.item}>
              <WeekSection group={item.group} renderRow={renderRow} />
            </ScreenColumn>
          ) : (
            <ScreenColumn style={styles.itemWide}>{renderTableRow(item.entry, item.last)}</ScreenColumn>
          )
        }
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
      <EditLogSheet ref={editLogSheet} today={today} onLockedChange={setLogEditBusy} />
      <AddFlockModal visible={showAddFlock} onClose={() => setShowAddFlock(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: 20, gap: 14, paddingBottom: 14 },
  columnWide: { paddingBottom: 0 },
  item: { paddingHorizontal: 20, paddingBottom: 14 },
  itemWide: { paddingBottom: 0 },
  center: { paddingVertical: 48, alignItems: "center", justifyContent: "center" },
  footer: { paddingHorizontal: 20, gap: 12, alignItems: "stretch" },
  footerWide: { paddingTop: 20 },
  more: { gap: 8 },
  note: { fontFamily: fontFamily.body, fontSize: 12, textAlign: "center" },
});
