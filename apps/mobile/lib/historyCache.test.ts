import { describe, expect, it } from "bun:test";

import type { HistoryExpense } from "./history";
import { replaceHistoryItem, savedExpenseItem, savedLogItem } from "./historyCache";

const expense: HistoryExpense = { id: "e1", date: "2026-12-01", amount: 12.5, category: "feed", memo: null };
const other: HistoryExpense = { id: "e2", date: "2026-11-30", amount: 3, category: "bedding", memo: "straw" };

describe("replaceHistoryItem", () => {
  it("replaces the row with the same id in whichever page holds it, leaving the rest", () => {
    const data = {
      pages: [
        { items: [other], nextCursor: 1 },
        { items: [expense], nextCursor: null },
      ],
      pageParams: [0, 1],
    };
    const saved = { ...expense, amount: 20 };
    const next = replaceHistoryItem(data, saved)!;
    expect(next.pages[1]!.items).toEqual([saved]);
    expect(next.pages[0]).toBe(data.pages[0]!);
    expect(next.pageParams).toBe(data.pageParams);
    expect(data.pages[1]!.items[0]).toEqual(expense);
  });

  it("leaves a row that moved days for the refetch", () => {
    const data = { pages: [{ items: [expense, other], nextCursor: 1 }], pageParams: [0] };
    expect(replaceHistoryItem(data, { ...expense, date: "2026-11-01", amount: 20 })).toBe(data);
  });

  it("returns the data untouched when the row isn't cached", () => {
    const data = { pages: [{ items: [other], nextCursor: null }], pageParams: [0] };
    expect(replaceHistoryItem(data, expense)).toBe(data);
    expect(replaceHistoryItem(undefined, expense)).toBeUndefined();
  });
});

describe("savedExpenseItem", () => {
  const input = { id: "e1", date: "2026-12-02", amount: 20, category: "feed", memo: "" };

  it("takes the server's returned row", () => {
    const row = { id: "e1", date: "2026-12-02", amount: 20, category: "feed", memo: null, flockId: "f1" };
    expect(savedExpenseItem(row, input)).toEqual({
      id: "e1",
      date: "2026-12-02",
      amount: 20,
      category: "feed",
      memo: null,
    });
  });

  it("falls back to the submitted values, stored the way the server stores them", () => {
    expect(savedExpenseItem(undefined, { ...input, category: " feed ", memo: " oats " })).toEqual({
      id: "e1",
      date: "2026-12-02",
      amount: 20,
      category: "feed",
      memo: "oats",
    });
    expect(savedExpenseItem({ id: "other" }, input).memo).toBeNull();
  });
});

describe("savedLogItem", () => {
  const input = { id: "l1", date: "2026-12-02", count: 6, breedId: null, notes: "  " };

  it("takes the server's returned row", () => {
    const row = { id: "l1", date: "2026-12-02", count: 6, breedId: "b1", notes: "ok", flockId: "f1" };
    expect(savedLogItem(row, input)).toEqual({ id: "l1", date: "2026-12-02", count: 6, breedId: "b1", notes: "ok" });
  });

  it("falls back to the submitted values, blank notes stored as none", () => {
    expect(savedLogItem(null, input)).toEqual({ id: "l1", date: "2026-12-02", count: 6, breedId: null, notes: null });
  });
});
