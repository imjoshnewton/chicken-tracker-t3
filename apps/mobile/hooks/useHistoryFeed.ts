import type { DateOnly } from "@flocknerd/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  entryKey,
  groupByWeek,
  mergeHistory,
  type HistoryEgg,
  type HistoryExpense,
  type HistoryFilter,
  type WeekGroup,
} from "../lib/history";
import {
  deleteMarkOf,
  deleteRefreshOutcome,
  feedStep,
  hiddenFor,
  hideDeleted,
  initialFeedState,
  noHiddenDeletes,
  releaseHidden,
  withoutHidden,
  type DeleteMark,
  type FeedEvent,
  type FeedSnapshot,
  type FeedState,
  type HiddenDeletes,
  type PageSnapshot,
} from "../lib/historyFeed";
import { loadMoreHistory, pendingHistoryEdits } from "../lib/historyEdits";
import { trpc } from "../lib/trpc";

export type HistoryFeed = {
  groups: WeekGroup[];
  isLoading: boolean;
  error: boolean;
  retry(): void;
  refresh(): Promise<void>;
  onEndReached(): void;
  loadingMore: boolean;
  /** Hides a confirmed delete under the flock it was made in (captured at tap). */
  markDeleted(key: string, flockId: string): void;
};

type PageQuery = {
  data?: { pages: unknown[] };
  hasNextPage: boolean;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  isError: boolean;
};

function pageSnapshot(q: PageQuery): PageSnapshot {
  return {
    pages: q.data?.pages.length ?? 0,
    hasNextPage: q.hasNextPage,
    isFetching: q.isFetching,
    isFetchingNextPage: q.isFetchingNextPage,
    isFetchNextPageError: q.isFetchNextPageError,
    isError: q.isError,
  };
}

/** A source is finished once its first page loaded and the server has no next page. */
const exhausted = (p: PageSnapshot) => p.pages > 0 && !p.hasNextPage;
/** A first page that failed: there is nothing to page from, so it is refetched instead. */
const firstPageFailed = (p: PageSnapshot) => p.pages === 0 && p.isError;

/**
 * The current flock's egg logs and expenses as one date-desc list grouped by week. Paging goes only through
 * `feedStep`; the raw pages are merged first and deleted rows are hidden from the merge's output.
 */
export function useHistoryFeed(flockId: string | null, filter: HistoryFilter, today: DateOnly): HistoryFeed {
  const enabled = !!flockId;
  const input = { flockId: flockId ?? "" };
  const logs = trpc.logs.getFlockLogPage.useInfiniteQuery(input, {
    initialCursor: 0,
    getNextPageParam: (p) => p.nextCursor,
    enabled,
  });
  const expenses = trpc.expenses.getFlockExpensePage.useInfiniteQuery(input, {
    initialCursor: 0,
    getNextPageParam: (p) => p.nextCursor,
    enabled,
  });

  const eggItems = useMemo(
    () => (logs.data?.pages ?? []).flatMap((p) => p.items as HistoryEgg[]),
    [logs.data],
  );
  const expenseItems = useMemo(
    () => (expenses.data?.pages ?? []).flatMap((p) => p.items as HistoryExpense[]),
    [expenses.data],
  );

  const eggsSnap = pageSnapshot(logs);
  const expensesSnap = pageSnapshot(expenses);

  // Merge on the raw pages: coverage needs each source's real last loaded row.
  const merged = useMemo(
    () =>
      mergeHistory(
        { items: eggItems, exhausted: exhausted(eggsSnap) },
        { items: expenseItems, exhausted: exhausted(expensesSnap) },
        filter,
      ),
    [eggItems, expenseItems, eggsSnap.pages, eggsSnap.hasNextPage, expensesSnap.pages, expensesSnap.hasNextPage, filter],
  );

  const [hidden, setHidden] = useState<HiddenDeletes>(noHiddenDeletes);
  const groups = useMemo(
    () => groupByWeek(withoutHidden(merged.shown, hiddenFor(hidden, flockId)), today, merged.coveredThrough),
    [merged, hidden, flockId, today],
  );

  // ---------- paging ----------

  const key = `${flockId}|${filter}`;
  const snapshot: FeedSnapshot = { eggs: eggsSnap, expenses: expensesSnap, shown: merged.shown.length, needs: merged.needs };
  const latest = useRef({ key, snapshot, logs, expenses, flockId });
  latest.current = { key, snapshot, logs, expenses, flockId };

  const feed = useRef<FeedState>(initialFeedState(key));
  /**
   * Set when this hook has just called `fetchNextPage()`: the snapshot from the last render predates that call
   * (it can still carry an old next-page error), so events wait for the render that reports the fetch.
   */
  const awaitingRender = useRef(false);
  const [stalled, setStalled] = useState(false);

  const dispatch = useCallback((type: FeedEvent["type"], ok?: boolean) => {
    if (awaitingRender.current) return;
    const cur = latest.current;
    const { state, fetch } = feedStep(feed.current, { type, key: cur.key, snapshot: cur.snapshot, ok });
    feed.current = state;
    setStalled(state.stalled);
    if (fetch) {
      awaitingRender.current = true;
      const q = fetch === "eggs" ? cur.logs : cur.expenses;
      // After an edit moved a row's day, this re-reads the loaded pages instead of appending (see loadMoreHistory).
      // Also cleared here in case the fetch is cancelled before a render reports it.
      void loadMoreHistory(q, fetch === "eggs" ? "egg" : "expense", cur.flockId ?? "", pendingHistoryEdits)
        .catch(() => {})
        .finally(() => {
          awaitingRender.current = false;
        });
    }
  }, []);

  // Observe whenever either result (or the merge, flock or filter) changes.
  const signature = JSON.stringify(snapshot) + key;
  useEffect(() => {
    awaitingRender.current = false;
    dispatch("observe");
  }, [signature, dispatch]);

  const onEndReached = useCallback(() => dispatch("endReached"), [dispatch]);

  const retry = useCallback(() => {
    const cur = latest.current;
    if (firstPageFailed(cur.snapshot.eggs) && filter !== "expenses") void cur.logs.refetch();
    if (firstPageFailed(cur.snapshot.expenses) && filter !== "eggs") void cur.expenses.refetch();
    dispatch("retry");
  }, [dispatch, filter]);

  const refresh = useCallback(async () => {
    const cur = latest.current;
    const [eggs, expenses] = await Promise.all([cur.logs.refetch(), cur.expenses.refetch()]);
    // A successful refetch of the sources in use resumes paging after a stall; a failed one keeps it.
    const ok = (filter === "expenses" || !eggs.isError) && (filter === "eggs" || !expenses.isError);
    dispatch("refreshed", ok);
  }, [dispatch, filter]);

  // ---------- deletes ----------

  const flockRef = useRef(flockId);
  flockRef.current = flockId;
  /**
   * Both page queries' timestamps when the last delete in the shown flock was confirmed; null when nothing waits on
   * a refresh. Kept in state so clearing it re-renders (it drives the loading state below). It is cleared when both
   * queries have new data, when either reports a new error, or when the flock changes. A delete confirmed after the
   * user switched flocks records no mark; its keys stay hidden under that flock until a later refresh there drops
   * them. Harmless: those rows were deleted.
   */
  const [deleteMark, setDeleteMark] = useState<{ flockId: string; mark: DeleteMark } | null>(null);

  const markDeleted = useCallback((k: string, id: string) => {
    setHidden((h) => hideDeleted(h, id, k));
    // The page queries' timestamps belong to the flock on screen; only they can tell when this delete's refresh lands.
    if (id === flockRef.current) {
      const cur = latest.current;
      setDeleteMark({ flockId: id, mark: deleteMarkOf(cur.logs, cur.expenses) });
    }
  }, []);

  const outcome = deleteRefreshOutcome(deleteMark?.mark ?? null, logs, expenses);
  useEffect(() => {
    if (!deleteMark) return;
    if (deleteMark.flockId !== flockId) {
      setDeleteMark(null);
      return;
    }
    if (outcome === "pending" || outcome === "none") return;
    setDeleteMark(null);
    if (outcome === "failed") return; // keys stay hidden; the rows were deleted
    const loadedKeys = new Set<string>([
      ...eggItems.map((e) => entryKey({ kind: "egg", ...e })),
      ...expenseItems.map((x) => entryKey({ kind: "expense", ...x })),
    ]);
    setHidden((h) => releaseHidden(h, deleteMark.flockId, { ok: !logs.isError && !expenses.isError, loadedKeys }));
  }, [deleteMark, outcome, logs.isError, expenses.isError, eggItems, expenseItems, flockId]);

  // ---------- status ----------

  const eggsFailed = filter !== "expenses" && firstPageFailed(eggsSnap);
  const expensesFailed = filter !== "eggs" && firstPageFailed(expensesSnap);
  const error = eggsFailed || expensesFailed || stalled;
  // Nothing showable yet while a source the merge still needs is loading or about to page.
  // Also while every row left is hidden by a delete whose refresh hasn't landed: the list may not really be empty.
  const awaitingRelease =
    deleteMark !== null && deleteMark.flockId === flockId && groups.length === 0 && hiddenFor(hidden, flockId).size > 0;
  const isLoading = enabled && !error && ((merged.shown.length === 0 && merged.needs !== null) || awaitingRelease);
  const loadingMore =
    (filter !== "expenses" && logs.isFetchingNextPage) || (filter !== "eggs" && expenses.isFetchingNextPage);

  return { groups, isLoading, error, retry, refresh, onEndReached, loadingMore, markDeleted };
}
