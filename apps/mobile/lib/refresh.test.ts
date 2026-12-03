import { describe, expect, it } from "bun:test";
import type { AppRouter } from "@flocknerd/api";
import { InfiniteQueryObserver, QueryClient, QueryObserver } from "@tanstack/react-query";
import { TRPCClientError, createTRPCClient, type TRPCLink } from "@trpc/client";
import { createTRPCQueryUtils } from "@trpc/react-query";
import { observable } from "@trpc/server/observable";

import {
  EXPENSE_CHANGE_QUERIES,
  LOG_CHANGE_QUERIES,
  fetchAfterSave,
  refreshAfterBreedChange,
  refreshAfterExpense,
  refreshAfterLog,
  refreshQueries,
  refreshTargets,
  totalsRangeFor,
  type Refreshable,
  type RefreshUtils,
} from "./refresh";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

const key = ["stats.getDailyTotals", { input: { flockId: "f1", from: "2026-11-26", to: "2026-12-04" } }];

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const reads: ReturnType<typeof deferred<string>>[] = [];
  const queryFn = () => {
    const d = deferred<string>();
    reads.push(d);
    return d.promise;
  };
  const exact = {
    cancel: () => client.cancelQueries({ queryKey: key, exact: true }),
    fetch: () => client.fetchQuery({ queryKey: key, queryFn, staleTime: 0 }),
  };
  return { client, reads, queryFn, exact };
}

describe("fetchAfterSave", () => {
  it("a plain fetch reuses a read started before the save (the bug being fixed)", async () => {
    const { reads, exact } = setup();
    const before = exact.fetch();
    const after = exact.fetch();
    expect(reads.length).toBe(1);
    reads[0]!.resolve("stale");
    expect(await after).toBe("stale");
    await before;
  });

  it("starts a fresh read: a pre-save read that resolves later is neither returned nor cached", async () => {
    const { client, reads, exact } = setup();
    const before = exact.fetch().catch((e: unknown) => e);
    expect(reads.length).toBe(1);

    const after = fetchAfterSave(exact);
    await settle();
    expect(reads.length).toBe(2);

    reads[1]!.resolve("fresh");
    expect(await after).toBe("fresh");
    // The read from before the save lands last, with stale data.
    reads[0]!.resolve("stale");
    await before;
    await settle();
    expect(client.getQueryData(key)).toBe("fresh");
  });

  it("rejects when the fresh read fails", async () => {
    const { reads, exact } = setup();
    const after = fetchAfterSave(exact);
    await settle();
    reads[0]!.reject(new Error("offline"));
    await expect(after).rejects.toThrow("offline");
  });

  it("with nothing in flight it just fetches", async () => {
    const { client, reads, exact } = setup();
    client.setQueryData(key, "old");
    const after = fetchAfterSave(exact);
    await settle();
    expect(reads.length).toBe(1);
    reads[0]!.resolve("fresh");
    expect(await after).toBe("fresh");
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Task 6: shared refresh after saves, deletes and breed changes.
// ---------------------------------------------------------------------------------------------------------------

describe("refreshQueries", () => {
  const listKey = ["logs.getFlockLogPage", { input: { flockId: "f1" } }];

  it("a read started before the save that lands afterwards never leaves pre-save data fresh", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const reads: ReturnType<typeof deferred<string>>[] = [];
    const queryFn = () => {
      const d = deferred<string>();
      reads.push(d);
      return d.promise;
    };
    const observer = new QueryObserver(client, { queryKey: listKey, queryFn });
    const unsubscribe = observer.subscribe(() => {});
    await settle();
    expect(reads.length).toBe(1);

    const done = refreshQueries([
      {
        cancel: () => client.cancelQueries({ queryKey: listKey }),
        invalidate: () => client.invalidateQueries({ queryKey: listKey }),
      },
    ]);
    await settle();
    expect(reads.length).toBe(2);
    // The pre-save read lands after the refresh started.
    reads[0]!.resolve("stale");
    await settle();
    reads[1]!.resolve("fresh");
    await done;
    await settle();
    expect(client.getQueryData(listKey)).toBe("fresh");
    unsubscribe();
  });

  it("an unobserved read from before the save ends invalidated, never fresh with the old value", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const before = deferred<string>();
    client.setQueryData(listKey, "cached");
    const read = client.fetchQuery({ queryKey: listKey, queryFn: () => before.promise, staleTime: 0 }).catch(() => {});
    await settle();

    await refreshQueries([
      {
        cancel: () => client.cancelQueries({ queryKey: listKey }),
        invalidate: () => client.invalidateQueries({ queryKey: listKey }),
      },
    ]);
    before.resolve("stale");
    await read;
    await settle();
    const state = client.getQueryState(listKey)!;
    expect(state.data === "stale" && !state.isInvalidated).toBe(false);
    expect(state.isInvalidated).toBe(true);
  });

  it("cancels every target before any invalidate", async () => {
    const order: string[] = [];
    const target = (name: string): Refreshable => ({
      cancel: async () => {
        order.push(`cancel ${name}`);
      },
      invalidate: async () => {
        order.push(`invalidate ${name}`);
      },
    });
    await refreshQueries([target("a"), target("b"), target("c")]);
    expect(order).toEqual(["cancel a", "cancel b", "cancel c", "invalidate a", "invalidate b", "invalidate c"]);
  });

  it("never rejects: a failing invalidate or cancel does not stop the others", async () => {
    const invalidated: string[] = [];
    const ok = (name: string): Refreshable => ({
      cancel: async () => {},
      invalidate: async () => {
        invalidated.push(name);
      },
    });
    await expect(
      refreshQueries([
        ok("a"),
        { cancel: async () => {}, invalidate: () => Promise.reject(new Error("offline")) },
        { cancel: () => Promise.reject(new Error("boom")), invalidate: async () => {} },
        {
          cancel: () => {
            throw new Error("sync");
          },
          invalidate: () => {
            throw new Error("sync");
          },
        },
        ok("b"),
      ]),
    ).resolves.toBeUndefined();
    expect(invalidated).toEqual(["a", "b"]);
  });
});

describe("refresh query lists", () => {
  const shared = [
    "logs.getFlockLogPage",
    "expenses.getFlockExpensePage",
    "stats.getDailyTotals",
    "stats.getBreedRates",
    "stats.getRangeExpenses",
  ];

  it("both lists cover both History pages, every Trends read and the month strip", () => {
    for (const path of shared) {
      expect(LOG_CHANGE_QUERIES).toContain(path as (typeof LOG_CHANGE_QUERIES)[number]);
      expect(EXPENSE_CHANGE_QUERIES).toContain(path as (typeof EXPENSE_CHANGE_QUERIES)[number]);
    }
  });

  it("are exactly the planned procedures", () => {
    expect([...LOG_CHANGE_QUERIES]).toEqual([
      "stats.getDailyTotals",
      "stats.getStats",
      "stats.getBreedRates",
      "stats.getRangeExpenses",
      "flocks.getFlock",
      "logs.getLogs",
      "logs.getLogsByFlock",
      "logs.getFlockLogPage",
      "expenses.getFlockExpensePage",
    ]);
    expect([...EXPENSE_CHANGE_QUERIES]).toEqual([
      "expenses.getExpenses",
      "expenses.getFlockExpensePage",
      "logs.getFlockLogPage",
      "stats.getExpenseStats",
      "stats.getRangeExpenses",
      "stats.getDailyTotals",
      "stats.getBreedRates",
    ]);
  });
});

/** A fake `utils` recording every cancel / invalidate / fetch with its path and arguments. */
function recordingUtils() {
  const calls: { op: "cancel" | "invalidate" | "fetch"; path: string; args: unknown[] }[] = [];
  const proc = (path: string) => ({
    cancel: async (...args: unknown[]) => {
      calls.push({ op: "cancel", path, args });
    },
    invalidate: async (...args: unknown[]) => {
      calls.push({ op: "invalidate", path, args });
    },
    fetch: async (...args: unknown[]) => {
      calls.push({ op: "fetch", path, args });
      return [];
    },
  });
  const routers = {
    stats: [
      "getDailyTotals",
      "getStats",
      "getBreedRates",
      "getRangeExpenses",
      "getExpenseStats",
      "getFlockSummary",
      "getBreedStats",
    ],
    logs: ["getLogs", "getLogsByFlock", "getFlockLogPage"],
    expenses: ["getExpenses", "getFlockExpensePage"],
    flocks: ["getFlock", "getFlockBreeds", "getFlocks"],
  };
  const utils: Record<string, Record<string, ReturnType<typeof proc>>> = {};
  for (const [router, procs] of Object.entries(routers)) {
    utils[router] = {};
    for (const p of procs) utils[router]![p] = proc(`${router}.${p}`);
  }
  return { utils: utils as unknown as RefreshUtils, calls };
}

describe("refresh helpers (recording utils)", () => {
  it("refreshAfterExpense cancels then invalidates exactly EXPENSE_CHANGE_QUERIES, whole procedures", async () => {
    const { utils, calls } = recordingUtils();
    await refreshAfterExpense(utils);
    const cancels = calls.filter((c) => c.op === "cancel");
    const invalidates = calls.filter((c) => c.op === "invalidate");
    expect(cancels.map((c) => c.path)).toEqual([...EXPENSE_CHANGE_QUERIES]);
    expect(invalidates.map((c) => c.path)).toEqual([...EXPENSE_CHANGE_QUERIES]);
    expect(calls.slice(0, cancels.length).every((c) => c.op === "cancel")).toBe(true);
    for (const c of [...cancels, ...invalidates]) expect(c.args[0]).toBeUndefined();
    expect(calls.some((c) => c.op === "fetch")).toBe(false);
  });

  it("refreshAfterLog re-reads the exact totals range, then touches exactly LOG_CHANGE_QUERIES", async () => {
    const { utils, calls } = recordingUtils();
    const range = totalsRangeFor("f1", "2026-12-03");
    expect(await refreshAfterLog(utils, "f1", "2026-12-03")).toBe(true);
    expect(calls[0]).toEqual({ op: "cancel", path: "stats.getDailyTotals", args: [range] });
    expect(calls[1]!.op).toBe("fetch");
    expect(calls[1]!.path).toBe("stats.getDailyTotals");
    expect(calls[1]!.args[0]).toEqual(range);
    const rest = calls.slice(2);
    const cancels = rest.filter((c) => c.op === "cancel");
    const invalidates = rest.filter((c) => c.op === "invalidate");
    expect(cancels.map((c) => c.path)).toEqual([...LOG_CHANGE_QUERIES]);
    expect(invalidates.map((c) => c.path)).toEqual([...LOG_CHANGE_QUERIES]);
    expect(rest.slice(0, cancels.length).every((c) => c.op === "cancel")).toBe(true);
    // Only the getDailyTotals invalidate skips the range just read.
    for (const c of invalidates) {
      expect(c.args[0]).toBeUndefined();
      const filters = c.args[1] as { predicate?: (q: { queryKey: readonly unknown[] }) => boolean } | undefined;
      if (c.path === "stats.getDailyTotals") {
        expect(filters?.predicate?.({ queryKey: [["stats", "getDailyTotals"], { input: range, type: "query" }] })).toBe(
          false,
        );
        expect(
          filters?.predicate?.({
            queryKey: [["stats", "getDailyTotals"], { input: { ...range, from: "2026-11-01" }, type: "query" }],
          }),
        ).toBe(true);
      } else {
        expect(filters).toBeUndefined();
      }
    }
  });

  it("refreshAfterLog invalidates every getDailyTotals range when the re-read failed", async () => {
    const { utils, calls } = recordingUtils();
    (utils.stats.getDailyTotals as { fetch: unknown }).fetch = () => Promise.reject(new Error("offline"));
    expect(await refreshAfterLog(utils, "f1", "2026-12-03")).toBe(false);
    const totals = calls.filter((c) => c.op === "invalidate" && c.path === "stats.getDailyTotals");
    expect(totals.length).toBe(1);
    expect(totals[0]!.args[1]).toBeUndefined();
  });

  it("refreshAfterBreedChange cancels and invalidates only that flock's getFlock and getFlockBreeds", async () => {
    const { utils, calls } = recordingUtils();
    await refreshAfterBreedChange(utils, "f1");
    expect(calls).toEqual([
      { op: "cancel", path: "flocks.getFlock", args: [{ flockId: "f1" }] },
      { op: "cancel", path: "flocks.getFlockBreeds", args: [{ flockId: "f1" }] },
      { op: "invalidate", path: "flocks.getFlock", args: [{ flockId: "f1" }] },
      { op: "invalidate", path: "flocks.getFlockBreeds", args: [{ flockId: "f1" }] },
    ]);
  });

  it("the helpers never reject", async () => {
    const { utils } = recordingUtils();
    const failing = utils as unknown as Record<string, Record<string, Record<string, unknown>>>;
    for (const router of Object.values(failing)) {
      for (const p of Object.values(router)) {
        p.cancel = () => Promise.reject(new Error("x"));
        p.invalidate = () => Promise.reject(new Error("x"));
        p.fetch = () => Promise.reject(new Error("x"));
      }
    }
    await expect(refreshAfterExpense(utils)).resolves.toBeUndefined();
    await expect(refreshAfterBreedChange(utils, "f1")).resolves.toBeUndefined();
    await expect(refreshAfterLog(utils, "f1", "2026-12-03")).resolves.toBe(false);
  });

  it("refreshTargets throws for a path utils doesn't have", () => {
    const { utils } = recordingUtils();
    expect(() => refreshTargets(utils, ["stats.nope"])).toThrow();
  });
});

// --- Real tRPC utils over a test link ---------------------------------------------------------------------------

type LinkCall = { path: string; input: unknown; d: ReturnType<typeof deferred<unknown>> };

/**
 * Real `createTRPCQueryUtils` over a link that answers each call with `{ path, input, version }`, the server's
 * version at the time it answers. Calls matching `hold` stay pending until the test resolves them.
 */
function realUtils() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const calls: LinkCall[] = [];
  const server = { version: "v1" };
  let hold: (c: { path: string; input: unknown }) => boolean = () => false;
  const testLink: TRPCLink<AppRouter> = () => ({ op }) =>
    observable((observer) => {
      const call: LinkCall = { path: op.path, input: op.input, d: deferred<unknown>() };
      calls.push(call);
      call.d.promise.then(
        (data) => {
          observer.next({ result: { type: "data", data } });
          observer.complete();
        },
        (e: unknown) => observer.error(TRPCClientError.from(e as Error)),
      );
      if (!hold(call)) queueMicrotask(() => call.d.resolve({ path: op.path, input: op.input, version: server.version }));
      return () => {};
    });
  const client = createTRPCClient<AppRouter>({ links: [testLink] });
  const utils = createTRPCQueryUtils<AppRouter>({ queryClient, client });
  return {
    queryClient,
    utils,
    calls,
    server,
    setHold(h: typeof hold) {
      hold = h;
    },
    held(path: string) {
      return calls.filter((c) => c.path === path);
    },
  };
}

const day = "2026-12-03";
const stateOf = (qc: QueryClient, queryKey: readonly unknown[]) => qc.getQueryState(queryKey as unknown[]);
const versionOf = (data: unknown) => (data as { version?: string } | undefined)?.version;

describe("refresh helpers (real tRPC utils)", () => {
  it("refreshAfterLog keeps the just-read range fresh and invalidates the other ranges and both History pages", async () => {
    const { queryClient, utils, server } = realUtils();
    const range = totalsRangeFor("f1", day);
    const other = { flockId: "f1", from: "2026-11-01", to: "2026-12-01" };
    utils.stats.getDailyTotals.setData(range, [] as never);
    utils.stats.getDailyTotals.setData(other, [] as never);
    utils.logs.getFlockLogPage.setData({ flockId: "f1", cursor: 0 }, { entries: [] } as never);
    utils.expenses.getFlockExpensePage.setData({ flockId: "f1", cursor: 0 }, { entries: [] } as never);
    server.version = "v2";

    expect(await refreshAfterLog(utils, "f1", day)).toBe(true);
    const key = (o: { queryKey: readonly unknown[] }) => o.queryKey;
    const fresh = stateOf(queryClient, key(utils.stats.getDailyTotals.queryOptions(range)))!;
    expect(fresh.isInvalidated).toBe(false);
    expect(versionOf(fresh.data)).toBe("v2");
    expect(stateOf(queryClient, key(utils.stats.getDailyTotals.queryOptions(other)))!.isInvalidated).toBe(true);
    expect(
      stateOf(queryClient, key(utils.logs.getFlockLogPage.queryOptions({ flockId: "f1", cursor: 0 })))!.isInvalidated,
    ).toBe(true);
    expect(
      stateOf(queryClient, key(utils.expenses.getFlockExpensePage.queryOptions({ flockId: "f1", cursor: 0 })))!
        .isInvalidated,
    ).toBe(true);
  });

  it("refreshAfterLog cancels an in-flight getRangeExpenses read and refetches it", async () => {
    const { queryClient, utils, server, setHold, held } = realUtils();
    const input = { flockId: "f1", from: "2026-07-01", to: "2026-12-04" };
    let first = true;
    setHold((c) => {
      if (c.path === "stats.getRangeExpenses" && first) {
        first = false;
        return true;
      }
      return false;
    });
    const observer = new QueryObserver(queryClient, utils.stats.getRangeExpenses.queryOptions(input));
    const unsubscribe = observer.subscribe(() => {});
    await settle();
    expect(held("stats.getRangeExpenses").length).toBe(1);
    server.version = "v2";

    await refreshAfterLog(utils, "f1", day);
    await settle();
    expect(held("stats.getRangeExpenses").length).toBe(2);
    // The read from before the save lands last.
    held("stats.getRangeExpenses")[0]!.d.resolve({ version: "stale" });
    await settle();
    const result = observer.getCurrentResult();
    expect(result.status).toBe("success");
    expect(versionOf(result.data)).toBe("v2");
    unsubscribe();
  });

  it("refreshAfterBreedChange refreshes both of f1's breed lists and its flock, and leaves f2 fresh", async () => {
    const { queryClient, utils } = realUtils();
    utils.flocks.getFlockBreeds.setData({ flockId: "f1", includeDeleted: true }, [] as never);
    utils.flocks.getFlockBreeds.setData({ flockId: "f1" }, [] as never);
    utils.flocks.getFlockBreeds.setData({ flockId: "f2", includeDeleted: true }, [] as never);
    utils.flocks.getFlock.setData({ flockId: "f1" }, {} as never);
    utils.flocks.getFlock.setData({ flockId: "f2" }, {} as never);

    await refreshAfterBreedChange(utils, "f1");
    const inv = (k: readonly unknown[]) => stateOf(queryClient, k)!.isInvalidated;
    expect(inv(utils.flocks.getFlockBreeds.queryOptions({ flockId: "f1", includeDeleted: true }).queryKey)).toBe(true);
    expect(inv(utils.flocks.getFlockBreeds.queryOptions({ flockId: "f1" }).queryKey)).toBe(true);
    expect(inv(utils.flocks.getFlock.queryOptions({ flockId: "f1" }).queryKey)).toBe(true);
    expect(inv(utils.flocks.getFlockBreeds.queryOptions({ flockId: "f2", includeDeleted: true }).queryKey)).toBe(false);
    expect(inv(utils.flocks.getFlock.queryOptions({ flockId: "f2" }).queryKey)).toBe(false);
  });

  it("regression: another flock's first breed and flock reads in flight are not cancelled by a breed change", async () => {
    const { queryClient, utils, setHold, held } = realUtils();
    setHold((c) => (c.input as { flockId?: string } | undefined)?.flockId === "f2");
    const breeds = new QueryObserver(
      queryClient,
      utils.flocks.getFlockBreeds.queryOptions({ flockId: "f2", includeDeleted: true }),
    );
    const flock = new QueryObserver(queryClient, utils.flocks.getFlock.queryOptions({ flockId: "f2" }));
    const offs = [breeds.subscribe(() => {}), flock.subscribe(() => {})];
    await settle();
    expect(held("flocks.getFlockBreeds").length).toBe(1);
    expect(held("flocks.getFlock").length).toBe(1);

    await refreshAfterBreedChange(utils, "f1");
    // f2's original reads were never cancelled: no new request, and their answers land.
    expect(held("flocks.getFlockBreeds").length).toBe(1);
    expect(held("flocks.getFlock").length).toBe(1);
    held("flocks.getFlockBreeds")[0]!.d.resolve([{ id: "b" }]);
    held("flocks.getFlock")[0]!.d.resolve({ id: "f2" });
    await settle();
    expect(breeds.getCurrentResult().status).toBe("success");
    expect(flock.getCurrentResult().status).toBe("success");
    expect(flock.getCurrentResult().data).toEqual({ id: "f2" } as never);
    offs.forEach((off) => off());
  });

  for (const [name, run] of [
    ["refreshAfterLog", (u: RefreshUtils) => refreshAfterLog(u, "f1", day)],
    ["refreshAfterExpense", (u: RefreshUtils) => refreshAfterExpense(u)],
  ] as const) {
    it(`regression: ${name} never leaves another flock's first History page or totals range stuck idle`, async () => {
      const { queryClient, utils, setHold, held } = realUtils();
      // Only the first read of each is held (in flight); the refetch after the cancel answers.
      const seen = new Set<string>();
      setHold((c) => {
        if (c.path !== "logs.getFlockLogPage" && !(c.path === "stats.getDailyTotals" && (c.input as { flockId: string }).flockId === "f2")) {
          return false;
        }
        if (seen.has(c.path)) return false;
        seen.add(c.path);
        return true;
      });
      const page = new InfiniteQueryObserver(
        queryClient,
        utils.logs.getFlockLogPage.infiniteQueryOptions(
          { flockId: "f2" },
          { initialCursor: 0, getNextPageParam: (p: { nextCursor?: number | null }) => p.nextCursor ?? undefined },
        ) as never,
      );
      const totals = new QueryObserver(
        queryClient,
        utils.stats.getDailyTotals.queryOptions({ flockId: "f2", from: "2026-11-26", to: "2026-12-04" }),
      );
      const offs = [page.subscribe(() => {}), totals.subscribe(() => {})];
      await settle();
      expect(held("logs.getFlockLogPage").length).toBe(1);
      expect(held("stats.getDailyTotals").length).toBe(1);

      await run(utils);
      await settle();
      expect(page.getCurrentResult().status).toBe("success");
      expect(totals.getCurrentResult().status).toBe("success");
      expect(page.getCurrentResult().fetchStatus).toBe("idle");
      expect(totals.getCurrentResult().fetchStatus).toBe("idle");
      offs.forEach((off) => off());
    });
  }
});
