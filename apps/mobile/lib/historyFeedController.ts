import { mergeHistory, type HistoryEgg, type HistoryExpense, type HistoryFilter } from "./history";
import { loadMoreHistory, type PendingHistoryEdits } from "./historyEdits";
import {
  feedStep,
  initialFeedState,
  type FeedEvent,
  type FeedSnapshot,
  type FeedState,
  type PageSnapshot,
} from "./historyFeed";

/** What the feed reads of an infinite page query's result. */
export type PageQueryResult = {
  data?: { pages: unknown[] };
  hasNextPage: boolean;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  isError: boolean;
};

/** What the feed does with an infinite page query. */
export type PageQuery = PageQueryResult & {
  refetch(): Promise<{ isError: boolean }>;
  fetchNextPage(): Promise<unknown>;
};

export function pageSnapshot(q: PageQueryResult): PageSnapshot {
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
export const exhausted = (p: PageSnapshot) => p.pages > 0 && !p.hasNextPage;
/** A first page that failed: there is nothing to page from, so it is refetched instead. */
export const firstPageFailed = (p: PageSnapshot) => p.pages === 0 && p.isError;

/** The merge of the raw pages (coverage needs each source's real last loaded row). */
export function mergeFeed(
  eggItems: HistoryEgg[],
  expenseItems: HistoryExpense[],
  eggs: PageSnapshot,
  expenses: PageSnapshot,
  filter: HistoryFilter,
) {
  return mergeHistory(
    { items: eggItems, exhausted: exhausted(eggs) },
    { items: expenseItems, exhausted: exhausted(expenses) },
    filter,
  );
}

/** The feed's view of the screen at the last render. */
export type FeedView = {
  key: string;
  snapshot: FeedSnapshot;
  logs: PageQuery;
  expenses: PageQuery;
  flockId: string | null;
  filter: HistoryFilter;
};

/**
 * History's paging, free of React: the screen's load-more (`onEndReached`), its "Try again" (`retry`), pull to refresh
 * and the observation of each new render all go through here. Paging goes only through `feedStep`; a page it asks
 * for is loaded with `loadMoreHistory`, so after a date move it re-reads the loaded pages instead of appending.
 * `stalled()` is the load-more error that History shows with "Try again".
 */
export function createHistoryFeedController(deps: {
  read(): FeedView;
  edits: PendingHistoryEdits;
  setStalled(b: boolean): void;
}) {
  let feed: FeedState | null = null;
  let stalled = false;
  /**
   * Set when a page was just asked for: the snapshot from the last render predates that call (it can still carry an
   * old next-page error), so events wait for the render that reports the fetch.
   */
  let awaitingRender = false;

  const dispatch = (type: FeedEvent["type"], ok?: boolean) => {
    if (awaitingRender) return;
    const cur = deps.read();
    const { state, fetch } = feedStep(feed ?? initialFeedState(cur.key), {
      type,
      key: cur.key,
      snapshot: cur.snapshot,
      ok,
    });
    feed = state;
    if (stalled !== state.stalled) {
      stalled = state.stalled;
      deps.setStalled(stalled);
    }
    if (fetch) {
      awaitingRender = true;
      const q = fetch === "eggs" ? cur.logs : cur.expenses;
      // Also cleared here in case the fetch is cancelled before a render reports it.
      void loadMoreHistory(q, fetch === "eggs" ? "egg" : "expense", cur.flockId ?? "", deps.edits)
        .catch(() => {})
        .finally(() => {
          awaitingRender = false;
        });
    }
  };

  return {
    stalled: () => stalled,
    /** A render reported new query results (or a new flock or filter). */
    observe() {
      awaitingRender = false;
      dispatch("observe");
    },
    onEndReached() {
      dispatch("endReached");
    },
    retry() {
      const cur = deps.read();
      if (firstPageFailed(cur.snapshot.eggs) && cur.filter !== "expenses") void cur.logs.refetch();
      if (firstPageFailed(cur.snapshot.expenses) && cur.filter !== "eggs") void cur.expenses.refetch();
      dispatch("retry");
    },
    async refresh() {
      const cur = deps.read();
      const [eggs, expenses] = await Promise.all([cur.logs.refetch(), cur.expenses.refetch()]);
      // A successful refetch of the sources in use resumes paging after a stall; a failed one keeps it.
      const ok = (cur.filter === "expenses" || !eggs.isError) && (cur.filter === "eggs" || !expenses.isError);
      dispatch("refreshed", ok);
    },
  };
}
