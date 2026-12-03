import type { Query, QueryClient, QueryFilters } from "@tanstack/react-query";

import { replaceHistoryItem } from "./historyCache";

export type HistoryKind = "egg" | "expense";

/** The tRPC paths of History's two infinite page queries. */
const PATHS: Record<HistoryKind, readonly [string, string]> = {
  egg: ["logs", "getFlockLogPage"],
  expense: ["expenses", "getFlockExpensePage"],
};

/** Which History page query a tRPC query key is (`[path, { input: { flockId }, type }]`), or null. */
export function historyQueryOf(key: readonly unknown[]): { kind: HistoryKind; flockId: string } | null {
  const [path, meta] = key;
  if (!Array.isArray(path) || path.length !== 2) return null;
  const kind = (Object.keys(PATHS) as HistoryKind[]).find((k) => PATHS[k][0] === path[0] && PATHS[k][1] === path[1]);
  const flockId = (meta as { input?: { flockId?: unknown } } | undefined)?.input?.flockId;
  return kind && typeof flockId === "string" ? { kind, flockId } : null;
}

const filterFor = (kind: HistoryKind, flockId: string): QueryFilters => ({
  predicate: (q: Query) => {
    const h = historyQueryOf(q.queryKey);
    return h !== null && h.kind === kind && h.flockId === flockId;
  },
});

/**
 * Cancels the flock's History reads in flight. Run as soon as an edit is confirmed: a read started before the save
 * would otherwise land afterwards with the old row.
 */
export function cancelHistory(qc: QueryClient, kind: HistoryKind, flockId: string): Promise<void> {
  return qc.cancelQueries(filterFor(kind, flockId));
}

/**
 * Puts the confirmed row into the flock's cached History pages, only where it is cached on the same day: a row that
 * moved days is left for the refetch, since moving it would change how far the loaded pages reach.
 */
export function patchHistoryRow<T extends { id: string; date: string }>(
  qc: QueryClient,
  kind: HistoryKind,
  flockId: string,
  item: T,
): void {
  qc.setQueriesData<{ pages: { items: T[] }[] }>(filterFor(kind, flockId), (d) => replaceHistoryItem(d, item));
}

/**
 * Rows whose confirmed edit History hasn't re-read yet (its refresh failed or is pending). Their Edit stays off until
 * a later full fetch of their flock's History succeeds; other rows stay editable.
 */
export type PendingHistoryEdits = {
  /** `moved`: the edit changed the row's day, so the server's page offsets no longer match the cached pages. */
  mark(kind: HistoryKind, flockId: string, id: string, moved?: boolean): void;
  isPending(kind: HistoryKind, id: string): boolean;
  /** The flock's cached pages are out of step with the server's offsets: load more must re-read them first. */
  isDirty(kind: HistoryKind, flockId: string): boolean;
  /** A full fetch of the flock's History pages succeeded: its rows and offsets are current. */
  settle(kind: HistoryKind, flockId: string): void;
  subscribe(listener: () => void): () => void;
  /** Changes whenever the marks do (for useSyncExternalStore). */
  version(): number;
};

export function createPendingHistoryEdits(): PendingHistoryEdits {
  const marks = new Map<string, string>(); // `${kind}:${id}` → flockId
  const dirty = new Set<string>(); // `${kind}:${flockId}`
  const listeners = new Set<() => void>();
  let v = 0;
  const changed = () => {
    v += 1;
    listeners.forEach((l) => l());
  };
  return {
    mark(kind, flockId, id, moved = false) {
      marks.set(`${kind}:${id}`, flockId);
      if (moved) dirty.add(`${kind}:${flockId}`);
      changed();
    },
    isPending: (kind, id) => marks.has(`${kind}:${id}`),
    isDirty: (kind, flockId) => dirty.has(`${kind}:${flockId}`),
    settle(kind, flockId) {
      let any = dirty.delete(`${kind}:${flockId}`);
      for (const [k, f] of marks) {
        if (f === flockId && k.startsWith(`${kind}:`)) {
          marks.delete(k);
          any = true;
        }
      }
      if (any) changed();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    version: () => v,
  };
}

/**
 * Settles the marks of a flock's History when its pages are fully fetched again (a refetch, not a page added by
 * scrolling, and not a cache write).
 */
export function watchHistoryFetches(qc: QueryClient, edits: PendingHistoryEdits): () => void {
  return qc.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "success" || event.action.manual) return;
    const h = historyQueryOf(event.query.queryKey);
    if (!h) return;
    const meta = event.query.state.fetchMeta as { fetchMore?: unknown } | null;
    if (meta?.fetchMore) return;
    edits.settle(h.kind, h.flockId);
  });
}

/**
 * History's "load more" for one page query. After a date move the server's offsets no longer line up with the cached
 * pages (appending would skip or repeat rows), so while the flock is dirty this re-reads the whole loaded range (same
 * page count, from the first page) instead; a successful re-read clears it (through `watchHistoryFetches`). A failed
 * one leaves the query in error with no new page, which the feed shows as its load-error / retry state.
 */
export function loadMoreHistory(
  q: { refetch(): Promise<unknown>; fetchNextPage(): Promise<unknown> },
  kind: HistoryKind,
  flockId: string,
  edits: PendingHistoryEdits,
): Promise<unknown> {
  return edits.isDirty(kind, flockId) ? q.refetch() : q.fetchNextPage();
}

/** The app's one store, watched by TRPCProvider and read by History and both edit flows. */
export const pendingHistoryEdits = createPendingHistoryEdits();
