import { TRPCClientError } from "@trpc/client";
import type { InfiniteData, InfiniteQueryObserverResult } from "@tanstack/react-query";
import { entryKey, type HistoryEntry } from "./history";

// ---------- paging ----------

type SourceName = "eggs" | "expenses";

export type PageSnapshot = {
  pages: number;
  hasNextPage: boolean;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  isError: boolean;
};

export function snapshotOf<TData extends InfiniteData<unknown, unknown>, TError>(
  r: InfiniteQueryObserverResult<TData, TError>,
): PageSnapshot {
  return {
    pages: r.data?.pages.length ?? 0,
    hasNextPage: r.hasNextPage,
    isFetching: r.isFetching,
    isFetchingNextPage: r.isFetchingNextPage,
    isFetchNextPageError: r.isFetchNextPageError,
    isError: r.isError,
  };
}

export type FeedState = {
  key: string;
  pending: { source: SourceName; pagesBefore: number; shownBefore: number; cause: "end" | "auto" } | null;
  endRequested: boolean;
  stalled: boolean;
};

export function initialFeedState(key: string): FeedState {
  return { key, pending: null, endRequested: false, stalled: false };
}

export type FeedSnapshot = { eggs: PageSnapshot; expenses: PageSnapshot; shown: number; needs: SourceName | null };
/**
 * `refreshed`: a full refetch of the page queries settled; `ok` is true when every source in use succeeded. A
 * successful one clears a stall, and the request that failed becomes an end request again.
 */
export type FeedEvent = {
  type: "observe" | "endReached" | "retry" | "refreshed";
  key: string;
  snapshot: FeedSnapshot;
  ok?: boolean;
};
type StepResult = { state: FeedState; fetch: SourceName | null };

function issue(state: FeedState, snapshot: FeedSnapshot, source: SourceName, cause: "end" | "auto"): StepResult {
  return {
    state: {
      ...state,
      pending: { source, pagesBefore: snapshot[source].pages, shownBefore: snapshot.shown, cause },
      endRequested: cause === "end" ? false : state.endRequested,
    },
    fetch: source,
  };
}

const anyFetching = (s: FeedSnapshot) => s.eggs.isFetching || s.expenses.isFetching;

/** A source can page further: it has a first page and a next one. */
const hasMore = (p: PageSnapshot) => p.pages > 0 && p.hasNextPage;

/**
 * The History paging state machine. Every event carries the current snapshot of
 * both page queries and the raw merge, and returns which source (if any) to
 * `fetchNextPage()` on now. A page counts as loaded only when the pending
 * source's page count grew without a next-page error; row counts never decide it.
 */
export function feedStep(state: FeedState, e: FeedEvent): StepResult {
  const snapshot = e.snapshot;
  // 1. A flock or filter change starts over; anything pending for the old key is forgotten.
  let s = e.key === state.key ? state : initialFeedState(e.key);

  // 2.
  if (e.type === "endReached") s = { ...s, endRequested: true };
  if (e.type === "retry") s = { ...s, stalled: false };
  // A failed refresh leaves a stall in place, so a page that keeps failing never loops.
  if (e.type === "refreshed" && e.ok === true && s.stalled) s = { ...s, stalled: false, pending: null, endRequested: true };

  // 3. A next page is pending.
  if (s.pending) {
    const p = s.pending;
    const src = snapshot[p.source];
    if (src.isFetchingNextPage || src.isFetching) return { state: s, fetch: null };
    if (src.isFetchNextPageError || (src.isError && src.pages <= p.pagesBefore)) {
      // Keep the request; nothing fetches until retry.
      return { state: { ...s, pending: null, stalled: true, endRequested: true }, fetch: null };
    }
    if (src.pages > p.pagesBefore) {
      // Rows showed: the request (and any repeat endReached while it loaded) is satisfied.
      if (snapshot.shown > p.shownBefore) return { state: { ...s, pending: null, endRequested: false }, fetch: null };
      s = { ...s, pending: null };
      const needs = snapshot.needs;
      if (needs === null || !hasMore(snapshot[needs])) return { state: s, fetch: null };
      if (anyFetching(snapshot)) return { state: { ...s, endRequested: true }, fetch: null };
      return issue(s, snapshot, needs, "auto");
    }
    // Settled with no new page and no error: a concurrent refetch replaced it. Keep the chain going.
    s = { ...s, pending: null, endRequested: true };
  }

  // 4. Nothing pending.
  if (s.stalled) return { state: s, fetch: null };
  // fetchNextPage cancels a refetch in flight on its query, so never issue while either source fetches.
  if (anyFetching(snapshot)) return { state: s, fetch: null };
  const needs = snapshot.needs;
  if (needs === null) return { state: s, fetch: null };
  // A first page that failed has no data to page from (the screen refetches it); a finished source has nothing more.
  if (!hasMore(snapshot[needs])) return { state: s, fetch: null };
  if (s.endRequested) return issue(s, snapshot, needs, "end");
  if (snapshot.shown === 0) return issue(s, snapshot, needs, "auto");
  return { state: s, fetch: null };
}

// ---------- deletes ----------

/** Confirmed deletes still hidden, per flock: switching flocks never drops another flock's keys. */
export type HiddenDeletes = ReadonlyMap<string, ReadonlySet<string>>;

const none: ReadonlySet<string> = new Set();

export const noHiddenDeletes: HiddenDeletes = new Map();

export function hideDeleted(h: HiddenDeletes, flockId: string, key: string): HiddenDeletes {
  const keys = new Set(h.get(flockId) ?? []);
  keys.add(key);
  const next = new Map(h);
  next.set(flockId, keys);
  return next;
}

export function hiddenFor(h: HiddenDeletes, flockId: string | null): ReadonlySet<string> {
  return (flockId !== null && h.get(flockId)) || none;
}

/** After a successful refresh, keys the server no longer returns are dropped; a failed refresh keeps them hidden. */
export function releaseHidden(
  h: HiddenDeletes,
  flockId: string,
  refresh: { ok: boolean; loadedKeys: ReadonlySet<string> },
): HiddenDeletes {
  const cur = h.get(flockId);
  if (!refresh.ok || !cur) return h;
  const keys = new Set([...cur].filter(k => refresh.loadedKeys.has(k)));
  if (keys.size === cur.size) return h;
  const next = new Map(h);
  if (keys.size === 0) next.delete(flockId);
  else next.set(flockId, keys);
  return next;
}

type QueryTimes = { dataUpdatedAt: number; errorUpdatedAt: number };

/** Both page queries' timestamps when a delete in the shown flock was confirmed. */
export type DeleteMark = { logs: QueryTimes; expenses: QueryTimes };

export function deleteMarkOf(logs: QueryTimes, expenses: QueryTimes): DeleteMark {
  return {
    logs: { dataUpdatedAt: logs.dataUpdatedAt, errorUpdatedAt: logs.errorUpdatedAt },
    expenses: { dataUpdatedAt: expenses.dataUpdatedAt, errorUpdatedAt: expenses.errorUpdatedAt },
  };
}

/**
 * Where the refresh after a delete stands: "loaded" once both page queries have new data, "failed" as soon as
 * either reports a new error (its data never advances, so waiting would never end), else "pending".
 */
export function deleteRefreshOutcome(
  mark: DeleteMark | null,
  logs: QueryTimes,
  expenses: QueryTimes,
): "none" | "pending" | "loaded" | "failed" {
  if (!mark) return "none";
  if (logs.errorUpdatedAt > mark.logs.errorUpdatedAt || expenses.errorUpdatedAt > mark.expenses.errorUpdatedAt) {
    return "failed";
  }
  if (logs.dataUpdatedAt > mark.logs.dataUpdatedAt && expenses.dataUpdatedAt > mark.expenses.dataUpdatedAt) {
    return "loaded";
  }
  return "pending";
}

/** Applied to the merge's output, never its input: coverage needs each source's real last loaded row. */
export function withoutHidden(shown: HistoryEntry[], hidden: ReadonlySet<string>): HistoryEntry[] {
  return hidden.size === 0 ? shown : shown.filter(e => !hidden.has(entryKey(e)));
}

/**
 * A delete the server answers with NOT_FOUND has nothing left to delete (a retried delete whose first try
 * succeeded, or a row removed elsewhere), so it counts as confirmed.
 */
export function isAlreadyDeleted(e: unknown): boolean {
  return e instanceof TRPCClientError && (e.data as { code?: unknown } | undefined)?.code === "NOT_FOUND";
}

export function createDeleteRunner<E extends { key: string }>(deps: {
  send(e: E): Promise<unknown>;
  beginSave(): (outcome?: "ok" | "failed") => void;
  onConfirmed(e: E): void;
  refresh(e: E): Promise<unknown>;
  onError(e: E): void;
}): { run(e: E): Promise<"done" | "skipped" | "failed">; inFlight(key: string): boolean } {
  const running = new Set<string>();
  return {
    inFlight: key => running.has(key),
    async run(e) {
      if (running.has(e.key)) return "skipped";
      running.add(e.key);
      let release: ((outcome?: "ok" | "failed") => void) | null = null;
      let ok = false;
      try {
        try {
          release = deps.beginSave();
          await deps.send(e);
          ok = true;
        } catch {
          deps.onError(e);
          return "failed";
        }
        try {
          deps.onConfirmed(e);
        } catch {
          // The server confirmed the delete; carry on to the refresh.
        }
        try {
          await deps.refresh(e);
        } catch {
          // The delete is confirmed; a failed refresh leaves the row hidden.
        }
        return "done";
      } finally {
        running.delete(e.key);
        // A failed refresh after a confirmed delete is still "ok".
        release?.(ok ? "ok" : "failed");
      }
    },
  };
}
