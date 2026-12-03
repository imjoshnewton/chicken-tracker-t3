import { addDaysDateOnly, type DateOnly } from "@flocknerd/shared";

import { notQueryFor } from "./today";
import type { trpc } from "./trpc";

/** One exact query: cancel its in-flight read, or start a new read of it. */
export type ExactQuery<T> = { cancel(): Promise<void>; fetch(): Promise<T> };

/**
 * Re-reads a query after a save. react-query's fetch joins a read that is already running, and a read started
 * before the save would return (and cache) data without it. Cancelling first makes the fetch start a new request.
 * Rejects when that request fails.
 */
export async function fetchAfterSave<T>(query: ExactQuery<T>): Promise<T> {
  await query.cancel();
  return query.fetch();
}

type Utils = ReturnType<typeof trpc.useUtils>;

/** The daily-totals range the Today screen reads for `date`. */
export function totalsRangeFor(flockId: string, date: DateOnly) {
  return { flockId, from: addDaysDateOnly(date, -7), to: addDaysDateOnly(date, 1) };
}

/**
 * After an egg log the server confirmed: re-reads the logged day's totals range (true when that read succeeded),
 * then invalidates everything else a log changes without waiting for it. The range just read is skipped; after a
 * failed read everything is invalidated so it is retried.
 */
export async function refreshAfterLog(utils: Utils, flockId: string, date: DateOnly): Promise<boolean> {
  const input = totalsRangeFor(flockId, date);
  let refreshed = true;
  try {
    await fetchAfterSave({
      cancel: () => utils.stats.getDailyTotals.cancel(input),
      fetch: () => utils.stats.getDailyTotals.fetch(input, { staleTime: 0 }),
    });
  } catch {
    refreshed = false;
  }
  void Promise.all([
    utils.stats.getDailyTotals.invalidate(undefined, refreshed ? { predicate: notQueryFor(input) } : undefined),
    utils.stats.getStats.invalidate(),
    utils.flocks.getFlock.invalidate(),
    utils.logs.getLogs.invalidate(),
    utils.logs.getLogsByFlock.invalidate(),
  ]).catch(() => {
    // The log is saved; stale queries refresh on their next fetch.
  });
  return refreshed;
}

