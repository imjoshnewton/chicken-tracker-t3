import { afterEach, describe, expect, it } from "bun:test";
import type { AppRouter } from "@flocknerd/api";
import { InfiniteQueryObserver, QueryClient, type InfiniteData } from "@tanstack/react-query";
import { TRPCClientError, createTRPCClient, type TRPCLink } from "@trpc/client";
import { createTRPCQueryUtils } from "@trpc/react-query";
import { observable } from "@trpc/server/observable";

import type { ExpenseUpdateInput } from "./expenseEdit";
import { createExpenseEditor } from "./expenseEditor";
import { mergeHistory, type HistoryEgg, type HistoryExpense } from "./history";
import {
  cancelHistory,
  createPendingHistoryEdits,
  patchHistoryRow,
  watchHistoryFetches,
  type HistoryKind,
} from "./historyEdits";
import type { LogUpdateInput } from "./logEdit";
import { createHistoryFeedController, mergeFeed, pageSnapshot, type PageQuery } from "./historyFeedController";
import { createLogEditSaver } from "./logEditSave";
import { refreshAfterExpense, refreshAfterLog } from "./refresh";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

const PAGE = 2;

type Rule = "hold" | "fail" | undefined;
type Call = { path: string; input: unknown; answer: unknown; d: ReturnType<typeof deferred<unknown>> };

/**
 * A real QueryClient and tRPC utils over a test server. Each read is answered with the server's rows as they were
 * when the read arrived, so a held read is a pre-save read; `rule` holds or fails calls by path.
 */
function harness(eggs: HistoryEgg[], expenses: HistoryExpense[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const server = { eggs: [...eggs], expenses: [...expenses] };
  const calls: Call[] = [];
  let rule: (path: string) => Rule = () => undefined;

  const pageOf = <T extends { id: string; date: string }>(rows: T[], cursor: number) => {
    const sorted = [...rows].sort((a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)));
    const items = sorted.slice(cursor * PAGE, cursor * PAGE + PAGE + 1);
    return { items: items.slice(0, PAGE), nextCursor: items.length > PAGE ? cursor + 1 : null };
  };
  // The page input's cursor is left out for the first page (the server's default is 0).
  const answer = (path: string, input: Record<string, unknown>): unknown => {
    if (path === "logs.getFlockLogPage") return pageOf(server.eggs, (input.cursor as number | undefined) ?? 0);
    if (path === "expenses.getFlockExpensePage") return pageOf(server.expenses, (input.cursor as number | undefined) ?? 0);
    if (path === "logs.updateLog") {
      const { id, date, count, breedId, notes } = input as LogUpdateInput;
      const row = { id, date, count, breedId, notes: notes.trim() || null };
      server.eggs = server.eggs.map((e) => (e.id === id ? row : e));
      return { ...row, flockId: "f1" };
    }
    if (path === "expenses.updateExpense") {
      const { id, date, amount, category, memo } = input as ExpenseUpdateInput;
      const row = { id, date, amount, category, memo: memo.trim() || null };
      server.expenses = server.expenses.map((e) => (e.id === id ? row : e));
      return { ...row, flockId: "f1" };
    }
    return [];
  };

  const link: TRPCLink<AppRouter> = () => ({ op }) =>
    observable((observer) => {
      const r = rule(op.path);
      const call: Call = { path: op.path, input: op.input, answer: undefined, d: deferred<unknown>() };
      calls.push(call);
      call.d.promise.then(
        (data) => {
          observer.next({ result: { type: "data", data } });
          observer.complete();
        },
        (e: unknown) => observer.error(TRPCClientError.from(e as Error)),
      );
      if (r === "fail") queueMicrotask(() => call.d.reject(new Error("offline")));
      else {
        call.answer = answer(op.path, op.input as Record<string, unknown>);
        if (r !== "hold") queueMicrotask(() => call.d.resolve(call.answer));
      }
      return () => {};
    });
  const client = createTRPCClient<AppRouter>({ links: [link] });
  const utils = createTRPCQueryUtils<AppRouter>({ queryClient, client });
  const edits = createPendingHistoryEdits();
  const unwatch = watchHistoryFetches(queryClient, edits);

  const getNextPageParam = (p: { nextCursor?: number | null }) => p.nextCursor ?? undefined;
  const eggPages = new InfiniteQueryObserver(
    queryClient,
    utils.logs.getFlockLogPage.infiniteQueryOptions({ flockId: "f1" }, { initialCursor: 0, getNextPageParam }) as never,
  );
  const expensePages = new InfiniteQueryObserver(
    queryClient,
    utils.expenses.getFlockExpensePage.infiniteQueryOptions({ flockId: "f1" }, { initialCursor: 0, getNextPageParam }) as never,
  );

  const cached = <T>(o: InfiniteQueryObserver) =>
    ((o.getCurrentResult().data as InfiniteData<{ items: T[] }> | undefined)?.pages ?? []).flatMap((p) => p.items);

  // History's feed, exactly as useHistoryFeed drives it: the same controller, fed each new result of both queries.
  const feed = createHistoryFeedController({
    read: () => {
      const logs = eggPages.getCurrentResult() as unknown as PageQuery;
      const expenses = expensePages.getCurrentResult() as unknown as PageQuery;
      const merged = mergeFeed(
        cached<HistoryEgg>(eggPages),
        cached<HistoryExpense>(expensePages),
        pageSnapshot(logs),
        pageSnapshot(expenses),
        "all",
      );
      return {
        key: "f1|all",
        snapshot: { eggs: pageSnapshot(logs), expenses: pageSnapshot(expenses), shown: merged.shown.length, needs: merged.needs },
        logs,
        expenses,
        flockId: "f1",
        filter: "all",
      };
    },
    edits,
    setStalled: () => {},
  });
  const offs = [eggPages.subscribe(() => feed.observe()), expensePages.subscribe(() => feed.observe())];
  const pagesOf = (kind: HistoryKind) => (kind === "egg" ? eggPages : expensePages);

  let locked = false;
  const history = {
    cancelHistory: (kind: HistoryKind, flockId: string) => cancelHistory(queryClient, kind, flockId),
    markPending: (kind: HistoryKind, flockId: string, id: string, moved: boolean) =>
      edits.mark(kind, flockId, id, moved),
    patch: (kind: HistoryKind, flockId: string, item: HistoryEgg | HistoryExpense) =>
      patchHistoryRow(queryClient, kind, flockId, item),
  };
  const saver = createLogEditSaver({
    update: (input) => client.logs.updateLog.mutate(input),
    beginSave: () => () => {},
    refresh: (flockId, days) => refreshAfterLog(utils, flockId, days),
    cancelHistory: (flockId) => history.cancelHistory("egg", flockId),
    markPending: (flockId, id, moved) => history.markPending("egg", flockId, id, moved),
    applySaved: (flockId, item) => history.patch("egg", flockId, item),
    onSaved: () => {},
    onDeleted: () => {},
    onFailed: () => {},
    setSaving: () => {},
    setLocked: (b) => {
      locked = b;
    },
  });
  const editor = createExpenseEditor({
    update: (input) => client.expenses.updateExpense.mutate(input),
    beginSave: () => () => {},
    refresh: () => refreshAfterExpense(utils),
    cancelHistory: (flockId) => history.cancelHistory("expense", flockId),
    markPending: (flockId, id, moved) => history.markPending("expense", flockId, id, moved),
    applySaved: (flockId, item) => history.patch("expense", flockId, item),
    onSaved: () => {},
    onError: () => {},
    setSaving: () => {},
    setLocked: (b) => {
      locked = b;
    },
  });

  /** History's Edit on a row: the cached row, or null when the tap is ignored (as History.onEdit decides). */
  const reopen = <T extends { id: string }>(kind: HistoryKind, id: string): (T & { flockId: string }) | null => {
    if (locked || edits.isPending(kind, id)) return null;
    const row = cached<T>(pagesOf(kind)).find((r) => r.id === id);
    return row ? { ...row, flockId: "f1" } : null;
  };

  return {
    queryClient,
    calls,
    server,
    edits,
    saver,
    editor,
    feed,
    eggPages,
    expensePages,
    reopen,
    eggs: () => cached<HistoryEgg>(eggPages),
    expenses: () => cached<HistoryExpense>(expensePages),
    setRule(r: (path: string) => Rule) {
      rule = r;
    },
    held: (path: string) => calls.filter((c) => c.path === path),
    dispose() {
      offs.forEach((o) => o());
      unwatch();
      queryClient.clear();
    },
  };
}

let current: ReturnType<typeof harness> | null = null;
afterEach(() => {
  current?.dispose();
  current = null;
});

const egg = (id: string, date: string, count: number): HistoryEgg => ({ id, date, count, breedId: null, notes: null });
const exp = (id: string, date: string, amount: number): HistoryExpense => ({
  id,
  date,
  amount,
  category: "feed",
  memo: null,
});

/** How far the loaded pages reach, as History's merge computes it from the cache. */
const eggCoverage = (rows: HistoryEgg[]) =>
  mergeHistory({ items: rows, exhausted: false }, { items: [], exhausted: true }, "eggs").coveredThrough;
const expenseCoverage = (rows: HistoryExpense[]) =>
  mergeHistory({ items: [], exhausted: true }, { items: rows, exhausted: false }, "expenses").coveredThrough;

describe("egg-log edit against History's real cache", () => {
  it("a pre-save History read landing during the totals wait can't undo the save; a failed refresh blocks only that row", async () => {
    const h = (current = harness([egg("l1", "2026-12-02", 4), egg("l2", "2026-12-01", 3)], []));
    await settle();
    expect(h.eggs().map((e) => e.count)).toEqual([4, 3]);

    // A History read is in flight from before the save.
    h.setRule((p) => (p === "logs.getFlockLogPage" ? "hold" : undefined));
    void h.eggPages.refetch();
    await settle();
    const preSave = h.held("logs.getFlockLogPage").at(-1)!;
    expect((preSave.answer as { items: HistoryEgg[] }).items[0]!.count).toBe(4);

    // The save: totals held, History's refresh read fails.
    h.setRule((p) =>
      p === "stats.getDailyTotals" ? "hold" : p === "logs.getFlockLogPage" ? "fail" : undefined,
    );
    const target = { ...egg("l1", "2026-12-02", 4), flockId: "f1" };
    const saving = h.saver.save(target, { id: "l1", date: "2026-12-02", count: 6, breedId: null, notes: "" });
    await settle();
    // The pre-save read lands while the totals are still being read.
    preSave.d.resolve(preSave.answer);
    await settle();
    expect(h.eggs().find((e) => e.id === "l1")!.count).toBe(6);

    h.held("stats.getDailyTotals").forEach((c) => c.d.resolve([]));
    expect(await saving).toBe("saved");
    await settle();
    expect(h.eggs().find((e) => e.id === "l1")!.count).toBe(6);
    // The refresh failed: this row waits for History; the others are editable.
    expect(h.reopen("egg", "l1")).toBeNull();
    expect(h.reopen<HistoryEgg>("egg", "l2")!.count).toBe(3);

    // A later successful History fetch releases it, with the saved values.
    h.setRule(() => undefined);
    await h.eggPages.refetch();
    await settle();
    expect(h.reopen<HistoryEgg>("egg", "l1")!.count).toBe(6);
  });

  it("after a date move, load more re-reads the loaded range before paging: no row lost, dates and coverage right", async () => {
    const h = (current = harness(
      [egg("l1", "2026-12-02", 4), egg("l2", "2026-12-01", 3), egg("l3", "2026-11-20", 2), egg("l4", "2026-11-10", 1)],
      [],
    ));
    await settle();
    expect(eggCoverage(h.eggs())).toBe("2026-12-01");

    h.setRule((p) => (p === "logs.getFlockLogPage" ? "fail" : undefined));
    const target = { ...egg("l1", "2026-12-02", 4), flockId: "f1" };
    expect(await h.saver.save(target, { id: "l1", date: "2026-11-01", count: 4, breedId: null, notes: "" })).toBe(
      "saved",
    );
    await settle();
    // Not moved in the cache: the loaded pages still reach Dec 1, not Nov 1.
    expect(h.eggs().map((e) => [e.id, e.date])).toEqual([
      ["l1", "2026-12-02"],
      ["l2", "2026-12-01"],
    ]);
    expect(eggCoverage(h.eggs())).toBe("2026-12-01");
    expect(h.reopen("egg", "l1")).toBeNull();
    expect(h.reopen("egg", "l2")).not.toBeNull();

    // History's load more (the feed's onEndReached) while the server's offsets have shifted: it re-reads the loaded
    // range instead of appending. Offline, so the re-read fails: nothing appended, still dirty, and History shows its
    // load-more error with "Try again".
    const reads = () => h.calls.filter((c) => c.path === "logs.getFlockLogPage");
    h.feed.onEndReached();
    await settle();
    expect(h.feed.stalled()).toBe(true);
    expect(h.eggPages.getCurrentResult().isError).toBe(true);
    expect(h.eggs().map((e) => e.id)).toEqual(["l1", "l2"]);
    expect(h.edits.isDirty("egg", "f1")).toBe(true);
    expect(reads().some((c) => (c.input as { cursor?: number }).cursor === 1)).toBe(false);
    // While stalled, scrolling asks for nothing more.
    const before = reads().length;
    h.feed.onEndReached();
    await settle();
    expect(reads().length).toBe(before);

    // Try again, online: the loaded range is re-read (clearing dirty) and paging goes on from the server's order.
    h.setRule(() => undefined);
    h.feed.retry();
    await settle();
    expect(h.feed.stalled()).toBe(false);
    expect(h.edits.isDirty("egg", "f1")).toBe(false);
    for (let i = 0; i < 3 && h.eggPages.getCurrentResult().hasNextPage; i++) {
      h.feed.onEndReached();
      await settle();
    }
    // Every row once (row 3 included), each on its saved day, and History knows it has them all.
    expect(h.eggs().map((e) => [e.id, e.date])).toEqual([
      ["l2", "2026-12-01"],
      ["l3", "2026-11-20"],
      ["l4", "2026-11-10"],
      ["l1", "2026-11-01"],
    ]);
    expect(h.eggPages.getCurrentResult().hasNextPage).toBe(false);
    expect(eggCoverage(h.eggs())).toBe("2026-11-01");
    expect(h.reopen<HistoryEgg>("egg", "l1")!.date).toBe("2026-11-01");
  });
});

describe("expense edit against History's real cache", () => {
  it("a pre-save History read landing after the save is confirmed can't undo it; a failed refresh blocks only that row", async () => {
    const h = (current = harness([], [exp("e1", "2026-12-02", 12.5), exp("e2", "2026-12-01", 3)]));
    await settle();

    h.setRule((p) => (p === "expenses.getFlockExpensePage" ? "hold" : undefined));
    void h.expensePages.refetch();
    await settle();
    const preSave = h.held("expenses.getFlockExpensePage").at(-1)!;

    h.setRule((p) =>
      p === "expenses.updateExpense" ? "hold" : p === "expenses.getFlockExpensePage" ? "fail" : undefined,
    );
    const target = { ...exp("e1", "2026-12-02", 12.5), flockId: "f1" };
    const saving = h.editor.save(target, { id: "e1", date: "2026-12-02", amount: 20, category: "feed", memo: "x" });
    await settle();
    const update = h.held("expenses.updateExpense")[0]!;
    update.d.resolve(update.answer);
    await settle();
    preSave.d.resolve(preSave.answer);
    expect(await saving).toBe("saved");
    await settle();
    expect(h.expenses().find((e) => e.id === "e1")).toMatchObject({ amount: 20, memo: "x" });
    expect(h.reopen("expense", "e1")).toBeNull();
    expect(h.reopen<HistoryExpense>("expense", "e2")!.amount).toBe(3);

    h.setRule(() => undefined);
    await h.expensePages.refetch();
    await settle();
    expect(h.reopen<HistoryExpense>("expense", "e1")!.amount).toBe(20);
  });

  it("after a date move, load more re-reads the loaded range before paging: no row lost, dates and coverage right", async () => {
    const h = (current = harness(
      [],
      [exp("e1", "2026-12-02", 12.5), exp("e2", "2026-12-01", 3), exp("e3", "2026-11-20", 2), exp("e4", "2026-11-10", 1)],
    ));
    await settle();
    expect(expenseCoverage(h.expenses())).toBe("2026-12-01");

    h.setRule((p) => (p === "expenses.getFlockExpensePage" ? "fail" : undefined));
    const target = { ...exp("e1", "2026-12-02", 12.5), flockId: "f1" };
    expect(
      await h.editor.save(target, { id: "e1", date: "2026-11-01", amount: 20, category: "feed", memo: "" }),
    ).toBe("saved");
    await settle();
    expect(h.expenses().map((e) => [e.id, e.date])).toEqual([
      ["e1", "2026-12-02"],
      ["e2", "2026-12-01"],
    ]);
    expect(expenseCoverage(h.expenses())).toBe("2026-12-01");
    expect(h.reopen("expense", "e1")).toBeNull();
    expect(h.reopen("expense", "e2")).not.toBeNull();

    // History's load more (the feed's onEndReached) while the server's offsets have shifted: it re-reads the loaded
    // range instead of appending. Offline, so the re-read fails: nothing appended, still dirty, and History shows its
    // load-more error with "Try again".
    const reads = () => h.calls.filter((c) => c.path === "expenses.getFlockExpensePage");
    h.feed.onEndReached();
    await settle();
    expect(h.feed.stalled()).toBe(true);
    expect(h.expensePages.getCurrentResult().isError).toBe(true);
    expect(h.expenses().map((e) => e.id)).toEqual(["e1", "e2"]);
    expect(h.edits.isDirty("expense", "f1")).toBe(true);
    expect(reads().some((c) => (c.input as { cursor?: number }).cursor === 1)).toBe(false);
    // While stalled, scrolling asks for nothing more.
    const before = reads().length;
    h.feed.onEndReached();
    await settle();
    expect(reads().length).toBe(before);

    // Try again, online: the loaded range is re-read (clearing dirty) and paging goes on from the server's order.
    h.setRule(() => undefined);
    h.feed.retry();
    await settle();
    expect(h.feed.stalled()).toBe(false);
    expect(h.edits.isDirty("expense", "f1")).toBe(false);
    for (let i = 0; i < 3 && h.expensePages.getCurrentResult().hasNextPage; i++) {
      h.feed.onEndReached();
      await settle();
    }
    // Every row once (row 3 included), each on its saved day, and History knows it has them all.
    expect(h.expenses().map((e) => [e.id, e.date])).toEqual([
      ["e2", "2026-12-01"],
      ["e3", "2026-11-20"],
      ["e4", "2026-11-10"],
      ["e1", "2026-11-01"],
    ]);
    expect(h.expensePages.getCurrentResult().hasNextPage).toBe(false);
    expect(expenseCoverage(h.expenses())).toBe("2026-11-01");
    expect(h.reopen<HistoryExpense>("expense", "e1")).toMatchObject({ date: "2026-11-01", amount: 20 });
  });

  it("an edit that keeps its day leaves paging alone", async () => {
    const h = (current = harness(
      [],
      [exp("e1", "2026-12-02", 12.5), exp("e2", "2026-12-01", 3), exp("e3", "2026-11-20", 2)],
    ));
    await settle();
    const target = { ...exp("e1", "2026-12-02", 12.5), flockId: "f1" };
    await h.editor.save(target, { id: "e1", date: "2026-12-02", amount: 20, category: "feed", memo: "" });
    await settle();
    expect(h.edits.isDirty("expense", "f1")).toBe(false);
    h.feed.onEndReached();
    await settle();
    expect(h.expenses().map((e) => e.id)).toEqual(["e1", "e2", "e3"]);
  });
});
