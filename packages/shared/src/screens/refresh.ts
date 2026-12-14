import { addDaysDateOnly, type DateOnly } from "../date-only";

import { notQueryFor } from "./today";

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

type Predicate = (q: { queryKey: readonly unknown[] }) => boolean;

/** The cancel / invalidate a procedure's utils offer (tRPC v11): cancel takes no predicate, invalidate does. */
type Proc<I> = {
  cancel(input?: I): Promise<void>;
  invalidate(input?: I, filters?: { predicate?: Predicate }): Promise<void>;
};

type TotalsInput = { flockId: string; from: string; to: string };

/**
 * The part of tRPC's utils the refresh helpers use. Both `trpc.useUtils()` and `createTRPCQueryUtils(...)`
 * satisfy it.
 */
export type RefreshUtils = {
  stats: {
    getDailyTotals: Proc<TotalsInput> & {
      fetch(input: TotalsInput, opts?: { staleTime?: number }): Promise<unknown>;
    };
    getStats: Proc<{ flockId: string }>;
    getBreedRates: Proc<{ flockId: string }>;
    getRangeExpenses: Proc<undefined>;
    getExpenseStats: Proc<undefined>;
    getBreedStats: Proc<undefined>;
    getMonthSummary: Proc<{ flockId: string }>;
  };
  logs: {
    getLogs: Proc<undefined>;
    getLogsByFlock: Proc<undefined>;
    getFlockLogPage: Proc<undefined>;
  };
  expenses: {
    getExpenses: Proc<undefined>;
    getFlockExpensePage: Proc<undefined>;
  };
  flocks: {
    getFlock: Proc<{ flockId: string }>;
    getFlockBreeds: Proc<{ flockId: string }>;
    getFlockLocation: Proc<{ flockId: string }>;
    getFlocks: Proc<undefined>;
  };
  auth: {
    getUser: Proc<{ clerkId: string }> & {
      fetch(input: { clerkId: string }, opts?: { staleTime?: number }): Promise<unknown>;
    };
    getUserNotifications: Proc<undefined>;
    getUserUnreadNotifications: Proc<undefined>;
  };
};

/** Something a save makes stale: cancel its in-flight reads, then invalidate it. */
export type Refreshable = { cancel(): Promise<void>; invalidate(): Promise<void> };

const attempt = (fn: () => Promise<unknown>) => {
  try {
    return Promise.resolve(fn()).catch(() => {});
  } catch {
    return Promise.resolve();
  }
};

/**
 * Cancels every target first (so a read started before the save can't land afterwards and look fresh), then
 * invalidates them all; active queries refetch. Never rejects: the save is done, and a query that failed to
 * refresh refreshes on its next fetch.
 */
export async function refreshQueries(targets: Refreshable[]): Promise<void> {
  await Promise.all(targets.map((t) => attempt(() => t.cancel())));
  await Promise.all(targets.map((t) => attempt(() => t.invalidate())));
}

/**
 * Every query an egg-log create, edit or delete changes: both History pages, every Trends read, the month strip,
 * and the legacy Flock page's production overlay (`getExpenseStats`) and top-breed indicator (`getBreedStats`).
 */
export const LOG_CHANGE_QUERIES = [
  "stats.getDailyTotals",
  "stats.getStats",
  "stats.getBreedRates",
  "stats.getRangeExpenses",
  "flocks.getFlock",
  "logs.getLogs",
  "logs.getLogsByFlock",
  "logs.getFlockLogPage",
  "expenses.getFlockExpensePage",
  "stats.getMonthSummary",
  "stats.getExpenseStats",
  "stats.getBreedStats",
] as const;

/** Every query an expense create, edit or delete changes: both History pages, every Trends read, the month strip. */
export const EXPENSE_CHANGE_QUERIES = [
  "expenses.getExpenses",
  "expenses.getFlockExpensePage",
  "logs.getFlockLogPage",
  "stats.getExpenseStats",
  "stats.getRangeExpenses",
  "stats.getDailyTotals",
  "stats.getBreedRates",
  "stats.getMonthSummary",
] as const;

/**
 * One target per `"router.procedure"` path. Each cancels the whole procedure and invalidates the same whole
 * procedure, so every query a cancel rolls back (another flock's first load returns to idle pending) is
 * invalidated and, when observed, refetched. A cancel is never wider than its invalidate; the one exception is
 * `keep`, a predicate applied to the invalidate only, used for the range `refreshAfterLog` has just re-read: it
 * holds data, so a cancel of it reverts to that data rather than to idle.
 */
export function refreshTargets(
  utils: RefreshUtils,
  paths: readonly string[],
  keep: Record<string, Predicate> = {},
): Refreshable[] {
  const routers = utils as unknown as Record<string, Record<string, Proc<undefined> | undefined> | undefined>;
  return paths.map((path) => {
    const [router, name] = path.split(".");
    const proc = router && name ? routers[router]?.[name] : undefined;
    if (!proc) throw new Error(`refreshTargets: unknown query ${path}`);
    const predicate = Object.prototype.hasOwnProperty.call(keep, path) ? keep[path] : undefined;
    return {
      cancel: () => proc.cancel(),
      invalidate: () => (predicate ? proc.invalidate(undefined, { predicate }) : proc.invalidate()),
    };
  });
}

/** The daily-totals range the Today screen reads for `date`. */
export function totalsRangeFor(flockId: string, date: DateOnly) {
  return { flockId, from: addDaysDateOnly(date, -7), to: addDaysDateOnly(date, 1) };
}

/** `refreshQueries` over `refreshTargets(...)`; an unknown path refreshes nothing rather than rejecting. */
function refreshPaths(utils: RefreshUtils, paths: readonly string[], keep?: Record<string, Predicate>): Promise<void> {
  let targets: Refreshable[];
  try {
    targets = refreshTargets(utils, paths, keep);
  } catch {
    return Promise.resolve();
  }
  return refreshQueries(targets);
}

/**
 * After an egg log the server confirmed: re-reads the totals range of each logged day (an edit that moved the
 * date passes both days) in parallel and resolves once those reads are done, with `refreshed` (true when every
 * read succeeded) and `rest`, one cancel and refresh of everything else a log changes. Callers show success right
 * away and hold the save lock until `rest` settles, so a slow refetch never keeps the user waiting. The ranges
 * just read are not invalidated again; a range whose read failed is, so it is retried. Neither promise rejects.
 */
export async function refreshAfterLog(
  utils: RefreshUtils,
  flockId: string,
  date: DateOnly | readonly DateOnly[],
): Promise<{ refreshed: boolean; rest: Promise<void> }> {
  const days: readonly DateOnly[] = typeof date === "string" ? [date] : date;
  const inputs = [...new Set(days)].map((day) => totalsRangeFor(flockId, day));
  const results = await Promise.all(
    inputs.map((input) =>
      fetchAfterSave({
        cancel: () => utils.stats.getDailyTotals.cancel(input),
        fetch: () => utils.stats.getDailyTotals.fetch(input, { staleTime: 0 }),
      }).then(
        () => true,
        () => false,
      ),
    ),
  );
  const fresh = inputs.filter((_, i) => results[i]).map((input) => notQueryFor(input));
  const keep: Record<string, Predicate> | undefined =
    fresh.length > 0 ? { "stats.getDailyTotals": (q) => fresh.every((notThis) => notThis(q)) } : undefined;
  return { refreshed: results.every(Boolean), rest: refreshPaths(utils, LOG_CHANGE_QUERIES, keep) };
}

/** After an expense create, edit or delete the server confirmed. Never rejects. */
export async function refreshAfterExpense(utils: RefreshUtils): Promise<void> {
  await refreshPaths(utils, EXPENSE_CHANGE_QUERIES);
}

/**
 * After a breed create, update or delete: cancels and invalidates only that flock's flock and breed reads and the
 * Trends reads that depend on breeds (`getBreedRates`, `getStats`). The partial input `{ flockId }` matches every
 * other input of that flock (both `includeDeleted` variants, every range). Each cancel has exactly the scope of
 * its invalidate; another flock's reads are never touched. Never rejects.
 */
export async function refreshAfterBreedChange(utils: RefreshUtils, flockId: string): Promise<void> {
  const scope = { flockId };
  const procs = [utils.flocks.getFlock, utils.flocks.getFlockBreeds, utils.stats.getBreedRates, utils.stats.getStats];
  await refreshQueries(
    procs.map((proc) => ({
      cancel: () => proc.cancel(scope),
      invalidate: () => proc.invalidate(scope),
    })),
  );
}

/**
 * After a flock update: cancels and invalidates the whole flock list and that flock's own reads (flock and location), each cancel with
 * the scope of its invalidate. Another flock's reads are never touched. Never rejects.
 */
export async function refreshAfterFlockChange(utils: RefreshUtils, flockId: string): Promise<void> {
  const scope = { flockId };
  await refreshQueries([
    { cancel: () => utils.flocks.getFlocks.cancel(), invalidate: () => utils.flocks.getFlocks.invalidate() },
    { cancel: () => utils.flocks.getFlock.cancel(scope), invalidate: () => utils.flocks.getFlock.invalidate(scope) },
    {
      cancel: () => utils.flocks.getFlockLocation.cancel(scope),
      invalidate: () => utils.flocks.getFlockLocation.invalidate(scope),
    },
  ]);
}

/**
 * After the default flock was saved: re-reads the signed-in user (the default lives on it) and resolves true when
 * that read succeeded. False means "saved, not yet shown": callers must not report success for it. Never rejects.
 */
export async function refreshAfterDefaultFlock(utils: RefreshUtils): Promise<boolean> {
  const input = { clerkId: "" };
  try {
    await fetchAfterSave({
      cancel: () => utils.auth.getUser.cancel(input),
      fetch: () => utils.auth.getUser.fetch(input, { staleTime: 0 }),
    });
    return true;
  } catch {
    return false;
  }
}

/** After a notification was marked read: the list and the unread count, whole procedures. Never rejects. */
export async function refreshAfterNotificationRead(utils: RefreshUtils): Promise<void> {
  await refreshPaths(utils, ["auth.getUserNotifications", "auth.getUserUnreadNotifications"]);
}
