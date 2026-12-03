import type { InfiniteData, InfiniteQueryObserverResult } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
import type { PageSnapshot } from "@flocknerd/shared";

/** The paging fields of one History page query, as `feedStep` reads them. */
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
