import { afterEach, describe, expect, it } from "bun:test";
import { TRPCClientError } from "@trpc/client";
import { InfiniteQueryObserver, QueryClient, type InfiniteData } from "@tanstack/react-query";
import { entryKey, groupByWeek, mergeHistory, type HistoryEgg, type HistoryExpense } from "./history";
import {
  createDeleteRunner,
  deleteMarkOf,
  deleteRefreshOutcome,
  feedStep,
  hiddenFor,
  hideDeleted,
  initialFeedState,
  isAlreadyDeleted,
  noHiddenDeletes,
  releaseHidden,
  snapshotOf,
  withoutHidden,
  type FeedEvent,
  type FeedSnapshot,
  type FeedState,
  type PageSnapshot,
} from "./historyFeed";

// ---------- helpers ----------

type Page<T> = { items: T[]; nextCursor: number | null };

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise(r => setTimeout(r, 0));

function pageSource<T>(client: QueryClient, name: string) {
  const calls: { cursor: number; d: ReturnType<typeof deferred<Page<T>>> }[] = [];
  const observer = new InfiniteQueryObserver<Page<T>, Error, InfiniteData<Page<T>, number>, readonly string[], number>(client, {
    queryKey: [name],
    initialPageParam: 0,
    getNextPageParam: last => last.nextCursor,
    queryFn: ({ pageParam }) => {
      const d = deferred<Page<T>>();
      calls.push({ cursor: pageParam, d });
      return d.promise;
    },
  });
  const unsubscribe = observer.subscribe(() => {});
  return { observer, calls, unsubscribe };
}

const idle: PageSnapshot = {
  pages: 1,
  hasNextPage: true,
  isFetching: false,
  isFetchingNextPage: false,
  isFetchNextPageError: false,
  isError: false,
};

function snap(eggs: Partial<PageSnapshot>, expenses: Partial<PageSnapshot>, shown: number, needs: FeedSnapshot["needs"]): FeedSnapshot {
  return { eggs: { ...idle, ...eggs }, expenses: { ...idle, ...expenses }, shown, needs };
}

const KEY = "f1|all";

function step(state: FeedState, type: FeedEvent["type"], snapshot: FeedSnapshot, key = KEY, ok?: boolean) {
  return feedStep(state, { type, key, snapshot, ok });
}

// ---------- snapshotOf + feedStep against a real InfiniteQueryObserver ----------

describe("snapshotOf and feedStep with a real InfiniteQueryObserver", () => {
  let cleanup: (() => void)[] = [];
  afterEach(() => {
    cleanup.forEach(f => f());
    cleanup = [];
  });

  it("endReached fetches once; a failed next page stalls; retry re-issues; the page lands", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const eggs = pageSource<HistoryEgg>(client, "eggs");
    const expenses = pageSource<HistoryExpense>(client, "expenses");
    cleanup.push(eggs.unsubscribe, expenses.unsubscribe, () => client.clear());

    const egg = (id: string, date: string): HistoryEgg => ({ id, date, count: 1, breedId: null, notes: null });
    const current = (): FeedSnapshot => {
      const e = snapshotOf(eggs.observer.getCurrentResult());
      const x = snapshotOf(expenses.observer.getCurrentResult());
      const items = <T>(r: { data?: InfiniteData<Page<T>, number> }) => r.data?.pages.flatMap(p => p.items) ?? [];
      const merged = mergeHistory(
        { items: items(eggs.observer.getCurrentResult()), exhausted: e.pages > 0 && !e.hasNextPage },
        { items: items(expenses.observer.getCurrentResult()), exhausted: x.pages > 0 && !x.hasNextPage },
        "all",
      );
      return { eggs: e, expenses: x, shown: merged.shown.length, needs: merged.needs };
    };

    let state = initialFeedState(KEY);
    // First pages in flight: nothing issued.
    expect(current().eggs.isFetching).toBe(true);
    expect(step(state, "observe", current()).fetch).toBeNull();

    eggs.calls[0]!.d.resolve({ items: [egg("e2", "2026-12-10"), egg("e1", "2026-12-09")], nextCursor: 1 });
    expenses.calls[0]!.d.resolve({ items: [{ id: "x1", date: "2026-12-08", amount: 5, category: "feed", memo: null }], nextCursor: null });
    await flush();

    let s = current();
    expect(s.eggs).toEqual({ pages: 1, hasNextPage: true, isFetching: false, isFetchingNextPage: false, isFetchNextPageError: false, isError: false });
    expect(s.expenses.hasNextPage).toBe(false);
    expect(s.shown).toBe(2);
    expect(s.needs).toBe("eggs");

    // Idle and loaded: observe alone does nothing.
    let r = step(state, "observe", s);
    expect(r.fetch).toBeNull();
    state = r.state;

    // endReached alone: exactly one fetch.
    r = step(state, "endReached", s);
    expect(r.fetch).toBe("eggs");
    state = r.state;
    expect(state.pending).toEqual({ source: "eggs", pagesBefore: 1, shownBefore: 2, cause: "end" });
    expect(state.endRequested).toBe(false);
    void eggs.observer.fetchNextPage();

    // An observe before the page lands: none.
    s = current();
    expect(s.eggs.isFetchingNextPage).toBe(true);
    r = step(state, "observe", s);
    expect(r.fetch).toBeNull();
    state = r.state;

    // The page fails.
    eggs.calls[1]!.d.reject(new Error("offline"));
    await flush();
    s = current();
    expect(s.eggs.isFetchNextPageError).toBe(true);
    expect(s.eggs.isError).toBe(true);
    expect(s.eggs.pages).toBe(1);
    expect(s.shown).toBe(2);
    r = step(state, "observe", s);
    expect(r.fetch).toBeNull();
    state = r.state;
    expect(state.stalled).toBe(true);
    expect(state.endRequested).toBe(true);
    expect(state.pending).toBeNull();

    // Stalled: later observes and endReached fetch nothing.
    expect(step(state, "observe", s).fetch).toBeNull();
    r = step(state, "endReached", s);
    expect(r.fetch).toBeNull();
    state = r.state;
    expect(eggs.calls.length).toBe(2);

    // retry alone re-issues the failed source; rows stay visible.
    r = step(state, "retry", s);
    expect(r.fetch).toBe("eggs");
    state = r.state;
    expect(state.stalled).toBe(false);
    void eggs.observer.fetchNextPage();
    s = current();
    expect(s.shown).toBe(2);
    expect(s.eggs.isFetchingNextPage).toBe(true);
    r = step(state, "observe", s);
    expect(r.fetch).toBeNull();
    state = r.state;

    eggs.calls[2]!.d.resolve({ items: [egg("e0", "2026-12-07")], nextCursor: null });
    await flush();
    s = current();
    expect(s.eggs).toEqual({ pages: 2, hasNextPage: false, isFetching: false, isFetchingNextPage: false, isFetchNextPageError: false, isError: false });
    expect(s.shown).toBe(4);
    expect(s.needs).toBeNull();
    r = step(state, "observe", s);
    expect(r.fetch).toBeNull();
    expect(r.state.pending).toBeNull();
    expect(r.state.stalled).toBe(false);
    expect(eggs.calls.length).toBe(3);
  });
});

// ---------- feedStep with snapshots ----------

describe("feedStep", () => {
  it("a page that adds nothing showable keeps fetching the limiting source", () => {
    let state = initialFeedState(KEY);
    let r = step(state, "endReached", snap({ pages: 1 }, { pages: 1 }, 5, "eggs"));
    expect(r.fetch).toBe("eggs");
    state = r.state;

    r = step(state, "observe", snap({ pages: 1, isFetching: true, isFetchingNextPage: true }, { pages: 1 }, 5, "eggs"));
    expect(r.fetch).toBeNull();
    state = r.state;

    // Page landed, nothing new showable: fetch again at once.
    r = step(state, "observe", snap({ pages: 2 }, { pages: 1 }, 5, "eggs"));
    expect(r.fetch).toBe("eggs");
    state = r.state;
    expect(state.pending).toEqual({ source: "eggs", pagesBefore: 2, shownBefore: 5, cause: "auto" });

    r = step(state, "observe", snap({ pages: 3 }, { pages: 1 }, 5, "eggs"));
    expect(r.fetch).toBe("eggs");
    state = r.state;

    // The limiting source changes: fetch that one.
    r = step(state, "observe", snap({ pages: 4 }, { pages: 1 }, 5, "expenses"));
    expect(r.fetch).toBe("expenses");
    state = r.state;
    expect(state.pending?.pagesBefore).toBe(1);

    // Something shows: stop.
    r = step(state, "observe", snap({ pages: 4 }, { pages: 2 }, 9, "expenses"));
    expect(r.fetch).toBeNull();
    expect(r.state.pending).toBeNull();
    expect(step(r.state, "observe", snap({ pages: 4 }, { pages: 2 }, 9, "expenses")).fetch).toBeNull();
  });

  it("stops when both sources are exhausted with nothing new", () => {
    let r = step(initialFeedState(KEY), "endReached", snap({ pages: 1 }, { pages: 1, hasNextPage: false }, 5, "eggs"));
    expect(r.fetch).toBe("eggs");
    r = step(r.state, "observe", snap({ pages: 2, hasNextPage: false }, { pages: 1, hasNextPage: false }, 5, null));
    expect(r.fetch).toBeNull();
    expect(r.state.pending).toBeNull();
    expect(step(r.state, "endReached", snap({ pages: 2, hasNextPage: false }, { pages: 1, hasNextPage: false }, 5, null)).fetch).toBeNull();
  });

  it("a failed next page never loops", () => {
    let r = step(initialFeedState(KEY), "endReached", snap({}, {}, 5, "eggs"));
    r = step(r.state, "observe", snap({ isError: true, isFetchNextPageError: true }, {}, 5, "eggs"));
    expect(r.fetch).toBeNull();
    expect(r.state.stalled).toBe(true);
    for (let i = 0; i < 5; i++) {
      r = step(r.state, i % 2 ? "observe" : "endReached", snap({ isError: true, isFetchNextPageError: true }, {}, 5, "eggs"));
      expect(r.fetch).toBeNull();
    }
    // isError with no new page (e.g. the flag not reported as forward) also counts as failed.
    let q = step(initialFeedState(KEY), "endReached", snap({}, {}, 5, "eggs"));
    q = step(q.state, "observe", snap({ isError: true }, {}, 5, "eggs"));
    expect(q.state.stalled).toBe(true);
    expect(q.fetch).toBeNull();
  });

  describe("refreshed", () => {
    const failed = snap({ pages: 1, isError: true, isFetchNextPageError: true }, {}, 5, "eggs");
    const stalledState = () => {
      let r = step(initialFeedState(KEY), "endReached", snap({}, {}, 5, "eggs"));
      expect(r.fetch).toBe("eggs");
      r = step(r.state, "observe", failed);
      expect(r.state.stalled).toBe(true);
      return r.state;
    };

    it("a successful refresh clears the stall, and scrolling fetches the next page again", () => {
      // The refetch has settled but another read is still running: nothing fetches yet.
      let r = step(stalledState(), "refreshed", snap({}, { isFetching: true }, 5, "eggs"), KEY, true);
      expect(r.state.stalled).toBe(false);
      expect(r.fetch).toBeNull();
      r = step(r.state, "endReached", snap({}, {}, 5, "eggs"));
      expect(r.fetch).toBe("eggs");
      expect(r.state.pending?.source).toBe("eggs");
    });

    it("the failed request carries over as an end request: an idle successful refresh fetches it", () => {
      const r = step(stalledState(), "refreshed", snap({}, {}, 5, "eggs"), KEY, true);
      expect(r.state.stalled).toBe(false);
      expect(r.fetch).toBe("eggs");
    });

    it("a failed refresh stays stalled and fetches nothing", () => {
      let r = step(stalledState(), "refreshed", snap({ isError: true }, {}, 5, "eggs"), KEY, false);
      expect(r.state.stalled).toBe(true);
      expect(r.fetch).toBeNull();
      r = step(r.state, "endReached", snap({ isError: true }, {}, 5, "eggs"));
      expect(r.fetch).toBeNull();
    });

    it("the page failing again after a successful refresh stalls again, without looping", () => {
      let r = step(stalledState(), "refreshed", snap({}, {}, 5, "eggs"), KEY, true);
      expect(r.fetch).toBe("eggs");
      r = step(r.state, "observe", failed);
      expect(r.state.stalled).toBe(true);
      expect(r.fetch).toBeNull();
      r = step(r.state, "endReached", failed);
      expect(r.fetch).toBeNull();
    });

    it("a successful refresh with no stall changes nothing", () => {
      const s0 = initialFeedState(KEY);
      const r = step(s0, "refreshed", snap({}, {}, 5, "eggs"), KEY, true);
      expect(r.state).toEqual(s0);
      expect(r.fetch).toBeNull();
    });
  });

  it("a key change while a page is pending resets, and the old page landing issues nothing", () => {
    let r = step(initialFeedState(KEY), "endReached", snap({}, {}, 5, "eggs"));
    expect(r.state.pending).not.toBeNull();
    r = step(r.state, "observe", snap({ pages: 1 }, { pages: 1 }, 3, "expenses"), "f2|all");
    expect(r.state).toEqual(initialFeedState("f2|all"));
    expect(r.fetch).toBeNull();
    // The old query's page lands later; the new key has nothing pending.
    r = step(r.state, "observe", snap({ pages: 2 }, { pages: 1 }, 3, "expenses"), "f2|all");
    expect(r.fetch).toBeNull();
    expect(r.state.pending).toBeNull();
  });

  it("a filter change drops a stall and an end request", () => {
    let r = step(initialFeedState(KEY), "endReached", snap({}, {}, 5, "eggs"));
    r = step(r.state, "observe", snap({ isError: true, isFetchNextPageError: true }, {}, 5, "eggs"));
    expect(r.state.stalled).toBe(true);
    r = step(r.state, "observe", snap({}, {}, 5, "eggs"), "f1|eggs");
    expect(r.state).toEqual(initialFeedState("f1|eggs"));
    expect(r.fetch).toBeNull();
  });

  it("a concurrent refetch: nothing while it runs, then the superseded end fetch is re-requested", () => {
    let r = step(initialFeedState(KEY), "endReached", snap({ pages: 2 }, {}, 5, "eggs"));
    expect(r.fetch).toBe("eggs");
    // An invalidation refetch replaces the in-flight next page.
    r = step(r.state, "observe", snap({ pages: 2, isFetching: true }, { isFetching: true }, 5, "eggs"));
    expect(r.fetch).toBeNull();
    r = step(r.state, "observe", snap({ pages: 2 }, { isFetching: true }, 5, "eggs"));
    expect(r.fetch).toBeNull();
    expect(r.state.pending).toBeNull();
    expect(r.state.endRequested).toBe(true);
    r = step(r.state, "observe", snap({ pages: 2 }, {}, 5, "eggs"));
    expect(r.fetch).toBe("eggs");
    expect(r.state.endRequested).toBe(false);
    expect(r.state.pending?.cause).toBe("end");
  });

  it("settling with no growth in the same step re-issues at once", () => {
    let r = step(initialFeedState(KEY), "endReached", snap({ pages: 2 }, {}, 5, "eggs"));
    r = step(r.state, "observe", snap({ pages: 2 }, {}, 5, "eggs"));
    expect(r.fetch).toBe("eggs");
    // A superseded auto fetch keeps the chain going too.
    let a = step(initialFeedState(KEY), "endReached", snap({ pages: 1 }, {}, 5, "eggs"));
    a = step(a.state, "observe", snap({ pages: 2 }, {}, 5, "eggs"));
    expect(a.state.pending?.cause).toBe("auto");
    a = step(a.state, "observe", snap({ pages: 2 }, {}, 5, "eggs"));
    expect(a.fetch).toBe("eggs");
    expect(a.state.pending?.pagesBefore).toBe(2);
  });

  it("a follow-up fetch never cancels a refresh running on the other source", () => {
    let r = step(initialFeedState(KEY), "endReached", snap({ pages: 1 }, {}, 5, "eggs"));
    expect(r.fetch).toBe("eggs");
    // The eggs page lands with nothing new; expenses now limit but are refreshing.
    r = step(r.state, "observe", snap({ pages: 2 }, { isFetching: true }, 5, "expenses"));
    expect(r.fetch).toBeNull();
    expect(r.state.pending).toBeNull();
    expect(r.state.endRequested).toBe(true);
    r = step(r.state, "observe", snap({ pages: 2 }, {}, 5, "expenses"));
    expect(r.fetch).toBe("expenses");
    expect(r.state.endRequested).toBe(false);
  });

  it("never fetches a source that has no next page", () => {
    // Rule 4.
    const done = snap({ pages: 1, hasNextPage: false }, {}, 5, "eggs");
    expect(step(initialFeedState(KEY), "endReached", done).fetch).toBeNull();
    expect(step(initialFeedState(KEY), "observe", snap({ pages: 1, hasNextPage: false }, {}, 0, "eggs")).fetch).toBeNull();
    // Rule 3's follow-up.
    let r = step(initialFeedState(KEY), "endReached", snap({ pages: 1 }, {}, 5, "eggs"));
    r = step(r.state, "observe", snap({ pages: 2, hasNextPage: false }, {}, 5, "eggs"));
    expect(r.fetch).toBeNull();
    expect(r.state.pending).toBeNull();
  });

  it("a duplicate endReached during a pending page is consumed when the page shows rows", () => {
    let r = step(initialFeedState(KEY), "endReached", snap({ pages: 1 }, {}, 5, "eggs"));
    r = step(r.state, "endReached", snap({ pages: 1, isFetching: true, isFetchingNextPage: true }, {}, 5, "eggs"));
    expect(r.fetch).toBeNull();
    r = step(r.state, "observe", snap({ pages: 2 }, {}, 9, "eggs"));
    expect(r.fetch).toBeNull();
    expect(r.state.endRequested).toBe(false);
    expect(step(r.state, "observe", snap({ pages: 2 }, {}, 9, "eggs")).fetch).toBeNull();
  });

  it("endReached while a refetch runs waits, then fetches once it settles", () => {
    let r = step(initialFeedState(KEY), "endReached", snap({}, { isFetching: true }, 5, "eggs"));
    expect(r.fetch).toBeNull();
    expect(r.state.endRequested).toBe(true);
    r = step(r.state, "observe", snap({}, {}, 5, "eggs"));
    expect(r.fetch).toBe("eggs");
    r = step(r.state, "observe", snap({ isFetching: true, isFetchingNextPage: true }, {}, 5, "eggs"));
    expect(r.fetch).toBeNull();
  });

  it("nothing shown yet: fetches the needed source without an end request", () => {
    expect(step(initialFeedState(KEY), "observe", snap({ pages: 1 }, { pages: 1 }, 0, "eggs")).fetch).toBe("eggs");
    expect(step(initialFeedState(KEY), "observe", snap({ pages: 1 }, { pages: 0, isFetching: true }, 0, "expenses")).fetch).toBeNull();
    expect(step(initialFeedState(KEY), "observe", snap({ pages: 1, hasNextPage: false }, { pages: 1, hasNextPage: false }, 0, null)).fetch).toBeNull();
  });

  it("a failed first page is left to refetch, not fetchNextPage", () => {
    const s = snap({ pages: 0, isError: true }, { pages: 1 }, 0, "eggs");
    expect(step(initialFeedState(KEY), "observe", s).fetch).toBeNull();
    expect(step(initialFeedState(KEY), "retry", s).fetch).toBeNull();
    expect(step(initialFeedState(KEY), "endReached", s).fetch).toBeNull();
  });
});

// ---------- hidden deletes ----------

describe("withoutHidden", () => {
  const egg = (id: string, date: string): HistoryEgg => ({ id, date, count: 1, breedId: null, notes: null });
  const eggs = { items: [egg("e10", "2026-12-10"), egg("e1", "2026-12-01")], exhausted: false };
  const expenses = { items: [{ id: "x5", date: "2026-12-05", amount: 4, category: "feed", memo: null }], exhausted: true };

  it("hides after the merge, so coverage uses the real last loaded row", () => {
    const merged = mergeHistory(eggs, expenses, "all");
    const visible = withoutHidden(merged.shown, new Set(["egg:e1"]));
    expect(visible.map(entryKey)).toEqual(["egg:e10", "expense:x5"]);

    // Filtering before the merge would wrongly hide Dec 5.
    const wrong = mergeHistory({ items: [eggs.items[0]!], exhausted: false }, expenses, "all");
    expect(wrong.shown.map(entryKey)).toEqual(["egg:e10"]);
  });

  it("week totals recompute without hidden rows", () => {
    const merged = mergeHistory({ items: eggs.items, exhausted: true }, expenses, "all");
    const before = groupByWeek(merged.shown, "2026-12-10", merged.coveredThrough);
    expect(before.map(g => [g.weekStart, g.eggs, g.spent])).toEqual([
      ["2026-12-07", 1, 0],
      ["2026-11-30", 1, 4],
    ]);
    const groups = groupByWeek(withoutHidden(merged.shown, new Set(["egg:e1"])), "2026-12-10", merged.coveredThrough);
    expect(groups[1]!.weekStart).toBe("2026-11-30");
    expect(groups[1]!.eggs).toBe(0);
    expect(groups[1]!.hasEggs).toBe(false);
    expect(groups[1]!.spent).toBe(4);
  });

  it("an empty set returns the rows", () => {
    const merged = mergeHistory(eggs, expenses, "all");
    expect(withoutHidden(merged.shown, new Set())).toEqual(merged.shown);
  });
});

describe("hidden deletes", () => {
  it("survive a failed refresh, drop when gone, stay when still loaded", () => {
    let h = hideDeleted(noHiddenDeletes, "f1", "egg:a");
    h = hideDeleted(h, "f1", "expense:b");
    expect([...hiddenFor(h, "f1")].sort()).toEqual(["egg:a", "expense:b"]);

    const failed = releaseHidden(h, "f1", { ok: false, loadedKeys: new Set() });
    expect([...hiddenFor(failed, "f1")].sort()).toEqual(["egg:a", "expense:b"]);

    const refreshed = releaseHidden(h, "f1", { ok: true, loadedKeys: new Set(["egg:a", "egg:z"]) });
    expect([...hiddenFor(refreshed, "f1")]).toEqual(["egg:a"]);
  });

  it("another flock sees none, and hiding there keeps its own set", () => {
    const h = hideDeleted(noHiddenDeletes, "f1", "egg:a");
    expect(hiddenFor(h, "f2").size).toBe(0);
    expect(hiddenFor(h, null).size).toBe(0);
    expect(hiddenFor(noHiddenDeletes, null).size).toBe(0);
    const other = hideDeleted(h, "f2", "egg:b");
    expect([...hiddenFor(other, "f2")]).toEqual(["egg:b"]);
    expect([...hiddenFor(other, "f1")]).toEqual(["egg:a"]);
  });

  it("hide in A, hide in B: A's key is still hidden when A comes back", () => {
    let h = hideDeleted(noHiddenDeletes, "A", "egg:a");
    h = hideDeleted(h, "B", "expense:b");
    expect([...hiddenFor(h, "A")]).toEqual(["egg:a"]);
    expect([...hiddenFor(h, "B")]).toEqual(["expense:b"]);
  });

  it("a refresh for one flock leaves the other flock's keys alone", () => {
    let h = hideDeleted(noHiddenDeletes, "f1", "egg:a");
    expect(releaseHidden(h, "f2", { ok: true, loadedKeys: new Set() })).toBe(h);
    h = hideDeleted(h, "f2", "egg:b");
    const released = releaseHidden(h, "f2", { ok: true, loadedKeys: new Set() });
    expect(hiddenFor(released, "f2").size).toBe(0);
    expect([...hiddenFor(released, "f1")]).toEqual(["egg:a"]);
  });
});

// ---------- delete runner ----------

describe("createDeleteRunner", () => {
  type Item = { key: string };

  function harness(opts: { send?: () => Promise<unknown>; refresh?: () => Promise<unknown> } = {}) {
    const log: string[] = [];
    let releases = 0;
    const outcomes: (string | undefined)[] = [];
    const sendD = deferred<unknown>();
    const runner = createDeleteRunner<Item>({
      send: e => {
        log.push(`send ${e.key}`);
        return opts.send ? opts.send() : sendD.promise;
      },
      beginSave: () => {
        log.push("begin");
        return (outcome?: "ok" | "failed") => {
          releases++;
          outcomes.push(outcome);
          log.push("release");
        };
      },
      onConfirmed: e => log.push(`confirmed ${e.key}`),
      refresh: e => {
        log.push(`refresh ${e.key}`);
        return opts.refresh ? opts.refresh() : Promise.resolve();
      },
      onError: e => log.push(`error ${e.key}`),
    });
    return { runner, log, sendD, releases: () => releases, outcomes };
  }

  it("a second run of the same key while in flight is skipped", async () => {
    const h = harness();
    const first = h.runner.run({ key: "egg:a" });
    expect(h.runner.inFlight("egg:a")).toBe(true);
    expect(await h.runner.run({ key: "egg:a" })).toBe("skipped");
    expect(h.log.filter(l => l.startsWith("send")).length).toBe(1);
    h.sendD.resolve(undefined);
    expect(await first).toBe("done");
    expect(h.runner.inFlight("egg:a")).toBe(false);
    expect(h.log).toEqual(["begin", "send egg:a", "confirmed egg:a", "refresh egg:a", "release"]);
    expect(h.releases()).toBe(1);
  });

  it("other keys run independently", async () => {
    const h = harness({ send: () => Promise.resolve() });
    const [a, b] = await Promise.all([h.runner.run({ key: "egg:a" }), h.runner.run({ key: "expense:b" })]);
    expect([a, b]).toEqual(["done", "done"]);
    expect(h.releases()).toBe(2);
  });

  it("a rejected send fails, reports once, never confirms, releases once", async () => {
    const h = harness({ send: () => Promise.reject(new Error("nope")) });
    expect(await h.runner.run({ key: "egg:a" })).toBe("failed");
    expect(h.log).toEqual(["begin", "send egg:a", "error egg:a", "release"]);
    expect(h.releases()).toBe(1);
    expect(h.outcomes).toEqual(["failed"]);
    expect(h.runner.inFlight("egg:a")).toBe(false);
  });

  it("a rejected refresh is still done, confirmed once, released once", async () => {
    const h = harness({ send: () => Promise.resolve(), refresh: () => Promise.reject(new Error("offline")) });
    expect(await h.runner.run({ key: "egg:a" })).toBe("done");
    expect(h.log).toEqual(["begin", "send egg:a", "confirmed egg:a", "refresh egg:a", "release"]);
    expect(h.releases()).toBe(1);
    expect(h.outcomes).toEqual(["ok"]);
  });

  it("a throwing beginSave fails without sending and leaves nothing in flight", async () => {
    let releases = 0;
    const errors: string[] = [];
    const sent: string[] = [];
    const runner = createDeleteRunner<Item>({
      send: e => {
        sent.push(e.key);
        return Promise.resolve();
      },
      beginSave: () => {
        throw new Error("busy");
      },
      onConfirmed: () => {},
      refresh: () => Promise.resolve(),
      onError: e => errors.push(e.key),
    });
    expect(await runner.run({ key: "egg:a" })).toBe("failed");
    expect(sent).toEqual([]);
    expect(errors).toEqual(["egg:a"]);
    expect(runner.inFlight("egg:a")).toBe(false);
    expect(releases).toBe(0);
  });

  it("a throwing onConfirmed still refreshes, releases once and returns done", async () => {
    let releases = 0;
    const log: string[] = [];
    const runner = createDeleteRunner<Item>({
      send: () => Promise.resolve(),
      beginSave: () => () => {
        releases++;
      },
      onConfirmed: () => {
        throw new Error("render");
      },
      refresh: e => {
        log.push(`refresh ${e.key}`);
        return Promise.resolve();
      },
      onError: e => log.push(`error ${e.key}`),
    });
    expect(await runner.run({ key: "egg:a" })).toBe("done");
    expect(log).toEqual(["refresh egg:a"]);
    expect(releases).toBe(1);
    expect(runner.inFlight("egg:a")).toBe(false);
  });

  it("the guard is set synchronously, before send is called", () => {
    const h = harness();
    void h.runner.run({ key: "egg:a" });
    expect(h.runner.inFlight("egg:a")).toBe(true);
    expect(h.log).toEqual(["begin", "send egg:a"]);
  });
});

describe("delete refresh outcome", () => {
  const q = (dataUpdatedAt: number, errorUpdatedAt: number) => ({ dataUpdatedAt, errorUpdatedAt });

  it("waits until both page queries have new data", () => {
    const mark = deleteMarkOf(q(10, 0), q(20, 0));
    expect(deleteRefreshOutcome(mark, q(10, 0), q(20, 0))).toBe("pending");
    expect(deleteRefreshOutcome(mark, q(11, 0), q(20, 0))).toBe("pending");
    expect(deleteRefreshOutcome(mark, q(10, 0), q(21, 0))).toBe("pending");
    expect(deleteRefreshOutcome(mark, q(11, 0), q(21, 0))).toBe("loaded");
  });

  it("a refresh that fails on either query settles it, even though no data arrived", () => {
    const mark = deleteMarkOf(q(10, 5), q(20, 0));
    expect(deleteRefreshOutcome(mark, q(10, 5), q(20, 0))).toBe("pending");
    expect(deleteRefreshOutcome(mark, q(10, 6), q(20, 0))).toBe("failed");
    expect(deleteRefreshOutcome(mark, q(10, 5), q(20, 1))).toBe("failed");
  });

  it("no mark: nothing waits", () => {
    expect(deleteRefreshOutcome(null, q(1, 0), q(1, 0))).toBe("none");
  });
});

describe("isAlreadyDeleted", () => {
  const serverError = (code: string) =>
    TRPCClientError.from({ error: { message: "x", code: -32004, data: { code, httpStatus: 404 } } });

  it("a NOT_FOUND from the server means the row is already gone", () => {
    expect(isAlreadyDeleted(serverError("NOT_FOUND"))).toBe(true);
  });

  it("any other failure is a real error", () => {
    expect(isAlreadyDeleted(serverError("INTERNAL_SERVER_ERROR"))).toBe(false);
    expect(isAlreadyDeleted(new Error("Network request failed"))).toBe(false);
    expect(isAlreadyDeleted({ data: { code: "NOT_FOUND" } })).toBe(false);
    expect(isAlreadyDeleted(undefined)).toBe(false);
  });
});
