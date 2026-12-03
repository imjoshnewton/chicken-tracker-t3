import { afterEach, describe, expect, it } from "bun:test";
import { TRPCClientError } from "@trpc/client";
import { InfiniteQueryObserver, QueryClient, type InfiniteData } from "@tanstack/react-query";
import { mergeHistory, type HistoryEgg, type HistoryExpense } from "./history";
import {
  feedStep,
  initialFeedState,
  isAlreadyDeleted,
  snapshotOf,
  type FeedEvent,
  type FeedSnapshot,
  type FeedState,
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

// ---------- NOT_FOUND counts as deleted ----------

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
