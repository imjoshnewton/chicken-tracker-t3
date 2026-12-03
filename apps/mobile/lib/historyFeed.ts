import { TRPCClientError } from "@trpc/client";
import type { InfiniteData, InfiniteQueryObserverResult } from "@tanstack/react-query";
import type { PageSnapshot } from "@flocknerd/shared";

export {
  createDeleteRunner,
  deleteMarkOf,
  deleteRefreshOutcome,
  feedStep,
  hiddenFor,
  hideDeleted,
  initialFeedState,
  noHiddenDeletes,
  releaseHidden,
  withoutHidden,
} from "@flocknerd/shared";
export type {
  PageSnapshot,
  FeedState,
  FeedSnapshot,
  FeedEvent,
  HiddenDeletes,
  DeleteMark,
} from "@flocknerd/shared";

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

/**
 * A delete the server answers with NOT_FOUND has nothing left to delete (a retried delete whose first try
 * succeeded, or a row removed elsewhere), so it counts as confirmed.
 */
export function isAlreadyDeleted(e: unknown): boolean {
  return e instanceof TRPCClientError && (e.data as { code?: unknown } | undefined)?.code === "NOT_FOUND";
}
