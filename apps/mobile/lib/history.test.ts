import { describe, expect, it } from "bun:test";
import {
  compareEntries,
  entryKey,
  groupByWeek,
  historyRowView,
  mergeHistory,
  monthStrip,
  monthStripValues,
  weekSummary,
  type HistoryEgg,
  type HistoryEntry,
  type HistoryExpense,
} from "./history";
import type { BreedInfo } from "./trends";

function egg(id: string, date: string, count = 1, breedId: string | null = null): HistoryEgg {
  return { id, date, count, breedId, notes: null };
}
function exp(id: string, date: string, amount = 10, category = "feed", memo: string | null = null): HistoryExpense {
  return { id, date, amount, category, memo };
}
const E = (e: HistoryEgg): HistoryEntry => ({ kind: "egg", ...e });
const X = (x: HistoryExpense): HistoryEntry => ({ kind: "expense", ...x });
const src = <T>(items: T[], exhausted: boolean) => ({ items, exhausted });
const pad = (n: number) => String(n).padStart(2, "0");

describe("compareEntries", () => {
  it("date desc, eggs before expenses on the same day, then id desc", () => {
    const rows = [X(exp("x1", "2026-11-28")), E(egg("e1", "2026-11-28")), E(egg("e2", "2026-11-28")), E(egg("e0", "2026-11-29")), X(exp("x2", "2026-11-28"))];
    expect([...rows].sort(compareEntries).map(entryKey)).toEqual([
      "egg:e0",
      "egg:e2",
      "egg:e1",
      "expense:x2",
      "expense:x1",
    ]);
  });
});

describe("mergeHistory", () => {
  it("exhausted eggs wait on expenses that are not exhausted", () => {
    const eggs = src([egg("a", "2026-11-29"), egg("b", "2026-11-28"), egg("c", "2026-11-27")], true);
    const expenses = src([exp("x", "2026-11-30"), exp("y", "2026-11-28")], false);
    const r = mergeHistory(eggs, expenses, "all");
    expect(r.shown.map(entryKey)).toEqual(["expense:x", "egg:a", "egg:b", "expense:y"]);
    expect(r.needs).toBe("expenses");
    expect(r.coveredThrough).toBe("2026-11-28");
  });

  it("30 + 30 on one day, loaded 25 + 25, then everything", () => {
    const day = "2026-11-20";
    const allEggs = Array.from({ length: 30 }, (_, i) => egg(`e${pad(i)}`, day)).sort((a, b) => (a.id < b.id ? 1 : -1));
    const allExp = Array.from({ length: 30 }, (_, i) => exp(`x${pad(i)}`, day)).sort((a, b) => (a.id < b.id ? 1 : -1));

    const first = mergeHistory(src(allEggs.slice(0, 25), false), src(allExp.slice(0, 25), false), "all");
    // Every egg on the day sorts before every expense, so only loaded eggs can show.
    const lastEgg = E(allEggs[24]!);
    const lastExp = X(allExp[24]!);
    for (const row of first.shown) {
      expect(compareEntries(row, lastEgg)).toBeLessThanOrEqual(0);
      expect(compareEntries(row, lastExp)).toBeLessThanOrEqual(0);
    }
    expect(first.shown.map(entryKey)).toEqual(allEggs.slice(0, 25).map(e => `egg:${e.id}`));
    expect(first.needs).toBe("eggs");

    const second = mergeHistory(src(allEggs, true), src(allExp.slice(0, 25), false), "all");
    expect(second.shown.length).toBe(55);
    expect(second.needs).toBe("expenses");

    const done = mergeHistory(src(allEggs, true), src(allExp, true), "all");
    const expected = [...allEggs.map(E), ...allExp.map(X)].sort(compareEntries).map(entryKey);
    expect(done.shown.map(entryKey)).toEqual(expected);
    expect(done.shown.length).toBe(60);
    expect(done.needs).toBeNull();
    expect(done.coveredThrough).toBeNull();
  });

  it("needs the source whose last row sorts first", () => {
    const r = mergeHistory(src([egg("a", "2026-11-29"), egg("b", "2026-11-25")], false), src([exp("x", "2026-11-27")], false), "all");
    // Expenses' last row (Nov 27) sorts before eggs' last row (Nov 25), so expenses limit.
    expect(r.needs).toBe("expenses");
    expect(r.shown.map(entryKey)).toEqual(["egg:a", "expense:x"]);
    expect(r.coveredThrough).toBe("2026-11-27");
    const tie = mergeHistory(src([egg("a", "2026-11-27")], false), src([exp("x", "2026-11-27")], false), "all");
    expect(tie.needs).toBe("eggs");
    expect(tie.shown.map(entryKey)).toEqual(["egg:a"]);
  });

  it("a duplicate id across two egg pages shows once (first wins)", () => {
    const r = mergeHistory(src([egg("a", "2026-11-29", 3), egg("b", "2026-11-28"), egg("b", "2026-11-28", 9)], true), src([], true), "all");
    expect(r.shown.map(entryKey)).toEqual(["egg:a", "egg:b"]);
    expect((r.shown[1] as HistoryEgg).count).toBe(1);
  });

  it("filter eggs ignores an unloaded expenses source", () => {
    const r = mergeHistory(src([egg("a", "2026-11-29")], false), src([], false), "eggs");
    expect(r.shown.map(entryKey)).toEqual(["egg:a"]);
    expect(r.needs).toBe("eggs");
    const done = mergeHistory(src([egg("a", "2026-11-29")], true), src([], false), "eggs");
    expect(done.needs).toBeNull();
    expect(done.coveredThrough).toBeNull();
  });

  it("filter expenses shows only expenses", () => {
    const r = mergeHistory(src([egg("a", "2026-11-29")], false), src([exp("x", "2026-11-28")], true), "expenses");
    expect(r.shown.map(entryKey)).toEqual(["expense:x"]);
    expect(r.needs).toBeNull();
  });

  it("both empty and exhausted", () => {
    expect(mergeHistory(src([], true), src([], true), "all")).toEqual({ shown: [], needs: null, coveredThrough: null });
  });

  it("nothing loaded yet", () => {
    const r = mergeHistory(src([], false), src([], false), "all");
    expect(r.shown).toEqual([]);
    expect(r.needs).not.toBeNull();
  });

  it("one source loaded, the other not yet", () => {
    const r = mergeHistory(src([egg("a", "2026-11-29")], false), src([], false), "all");
    expect(r.shown).toEqual([]);
    expect(r.needs).toBe("expenses");
  });
});

describe("groupByWeek", () => {
  const today = "2026-11-30"; // Monday
  const rows = [
    E(egg("a", "2026-11-30", 8)),
    E(egg("b", "2026-11-29", 50)),
    X(exp("x", "2026-11-28", 42)),
    E(egg("c", "2026-11-24", 8)),
    E(egg("d", "2026-11-18")),
    E(egg("e", "2026-10-28")),
  ];

  it("Monday-start weeks with titles", () => {
    const g = groupByWeek(rows, today, null);
    expect(g.map(w => [w.weekStart, w.title])).toEqual([
      ["2026-11-30", "This week"],
      ["2026-11-23", "Last week"],
      ["2026-11-16", "Nov 16 – 22"],
      ["2026-10-26", "Oct 26 – Nov 1"],
    ]);
    expect(g[1]!.eggs).toBe(58);
    expect(g[1]!.spent).toBe(42);
    expect(g[1]!.hasEggs).toBe(true);
    expect(g[1]!.hasExpenses).toBe(true);
    expect(g[1]!.entries.map(entryKey)).toEqual(["egg:b", "expense:x", "egg:c"]);
    expect(g[0]!.hasExpenses).toBe(false);
    expect(g.every(w => w.complete)).toBe(true);
  });

  it("another year gets the year", () => {
    const g = groupByWeek([E(egg("a", "2025-11-19"))], today, null);
    expect(g[0]!.title).toBe("Nov 17 – 23, 2025");
  });

  it("a week across a year boundary", () => {
    const g = groupByWeek([E(egg("a", "2026-01-02"))], "2026-03-02", null);
    expect(g[0]!.weekStart).toBe("2025-12-29");
    expect(g[0]!.title).toBe("Dec 29, 2025 – Jan 4");
    const old = groupByWeek([E(egg("a", "2025-01-02"))], "2026-03-02", null);
    expect(old[0]!.title).toBe("Dec 30, 2024 – Jan 5, 2025");
  });

  it("a week across a DST change", () => {
    // US DST ends Nov 1 2026, NZ DST starts Sep 27 2026.
    const g = groupByWeek([E(egg("a", "2026-11-01")), E(egg("b", "2026-10-26")), E(egg("c", "2026-09-27"))], today, null);
    expect(g.map(w => w.weekStart)).toEqual(["2026-10-26", "2026-09-21"]);
    expect(g[0]!.entries.length).toBe(2);
  });

  it("a log stored for today is in This week", () => {
    const g = groupByWeek([E(egg("a", "2026-12-06"))], "2026-12-06", null);
    expect(g[0]!.title).toBe("This week");
  });

  it("the oldest week is incomplete while coveredThrough is inside it", () => {
    const shown = rows.slice(0, 4); // down to Nov 24
    const inside = groupByWeek(shown, today, "2026-11-24");
    expect(inside.at(-1)!.weekStart).toBe("2026-11-23");
    expect(inside.at(-1)!.complete).toBe(false);
    expect(inside[0]!.complete).toBe(true);
    const onStart = groupByWeek(shown, today, "2026-11-23");
    expect(onStart.at(-1)!.complete).toBe(false);
    const before = groupByWeek(shown, today, "2026-11-22");
    expect(before.at(-1)!.complete).toBe(true);
    expect(groupByWeek(shown, today, null).at(-1)!.complete).toBe(true);
  });

  it("empty", () => {
    expect(groupByWeek([], today, null)).toEqual([]);
  });
});

describe("weekSummary", () => {
  const today = "2026-11-30";
  it("eggs only", () => {
    expect(weekSummary(groupByWeek([E(egg("a", "2026-11-30", 8))], today, null)[0]!)).toBe("8 eggs");
  });
  it("one egg", () => {
    expect(weekSummary(groupByWeek([E(egg("a", "2026-11-30", 1))], today, null)[0]!)).toBe("1 egg");
  });
  it("eggs and spent", () => {
    const g = groupByWeek([E(egg("a", "2026-11-29", 58)), X(exp("x", "2026-11-28", 41.6))], today, null)[0]!;
    expect(weekSummary(g)).toBe("58 eggs · $42 spent");
  });
  it("expenses only", () => {
    expect(weekSummary(groupByWeek([X(exp("x", "2026-11-28", 1234))], today, null)[0]!)).toBe("$1,234 spent");
  });
  it("null when incomplete", () => {
    expect(weekSummary(groupByWeek([E(egg("a", "2026-11-30", 8))], today, "2026-11-30")[0]!)).toBeNull();
  });
});

describe("historyRowView", () => {
  const breeds: BreedInfo[] = [
    { id: "b1", label: "Easter Egger", count: 4, averageProduction: 0.7, deleted: false },
    { id: "b2", label: "Orpington", count: 2, averageProduction: 0.6, deleted: true },
  ];

  it("egg with breed", () => {
    const v = historyRowView(E(egg("a", "2026-11-27", 8, "b1")), breeds);
    expect(v).toEqual({
      key: "egg:a",
      title: "Eggs collected",
      meta: "Fri, Nov 27 · Easter Egger",
      value: "8",
      tone: "egg",
      accessibilityLabel: "Eggs collected, 8, Friday, November 27, Easter Egger",
      deleteTitle: "Delete Log",
      deleteMessage: "Delete 8 egg log from Nov 27?",
    });
  });

  it("egg without breed, label as in the brief", () => {
    const v = historyRowView(E(egg("a", "2026-11-30", 8)), breeds);
    expect(v.meta).toBe("Mon, Nov 30");
    expect(v.accessibilityLabel).toBe("Eggs collected, 8, Monday, November 30");
    expect(v.deleteMessage).toBe("Delete 8 egg log from Nov 30?");
  });

  it("a deleted breed keeps its label; an unknown id shows none", () => {
    expect(historyRowView(E(egg("a", "2026-11-27", 2, "b2")), breeds).meta).toBe("Fri, Nov 27 · Orpington");
    expect(historyRowView(E(egg("a", "2026-11-27", 2, "zz")), breeds).meta).toBe("Fri, Nov 27");
  });

  it("expense with empty memo", () => {
    const v = historyRowView(X(exp("x", "2026-11-28", 29, "feed", "")), breeds);
    expect(v).toEqual({
      key: "expense:x",
      title: "Feed",
      meta: "Sat, Nov 28 · Feed",
      value: "$29",
      tone: "expense",
      accessibilityLabel: "Feed, $29, Saturday, November 28",
      deleteTitle: "Delete Expense",
      deleteMessage: "Delete $29 expense?",
    });
  });

  it("expense with memo", () => {
    const v = historyRowView(X(exp("x", "2026-11-28", 12.5, "feed", "  Layer pellets ")), breeds);
    expect(v.title).toBe("Layer pellets");
    expect(v.value).toBe("$12.50");
    expect(v.deleteMessage).toBe("Delete $12.50 expense?");
  });
});

describe("monthStrip", () => {
  it("Dec 31", () => {
    expect(monthStrip("2026-12-31")).toEqual({ from: "2026-12-01", to: "2027-01-01", label: "December" });
  });
  it("Jan 1", () => {
    expect(monthStrip("2027-01-01")).toEqual({ from: "2027-01-01", to: "2027-02-01", label: "January" });
  });
  it("Feb 28", () => {
    expect(monthStrip("2026-02-28")).toEqual({ from: "2026-02-01", to: "2026-03-01", label: "February" });
  });
});

describe("monthStripValues", () => {
  const totals = [
    { date: "2026-11-01", total: 200 },
    { date: "2026-11-02", total: 48 },
  ];
  const expenses = [
    { category: "feed", total: 50 },
    { category: "bedding", total: 20.75 },
  ];
  it("sums the month and speaks it as one sentence", () => {
    expect(monthStripValues("November", totals, expenses)).toEqual({
      eggs: 248,
      spent: 70.75,
      perDozen: 70.75 / (248 / 12),
      loading: false,
      accessibilityLabel: "November: 248 eggs, $71 spent, $3.42 per dozen",
    });
  });
  it("is loading, with no numbers, until both reads have data", () => {
    for (const [t, x] of [
      [undefined, expenses],
      [totals, undefined],
      [undefined, undefined],
    ] as const) {
      const v = monthStripValues("November", t, x);
      expect(v).toEqual({ eggs: null, spent: null, perDozen: null, loading: true, accessibilityLabel: "November: loading" });
    }
  });
  it("no eggs: per dozen is null and spoken as none", () => {
    const v = monthStripValues("December", [], [{ category: "feed", total: 12 }]);
    expect(v.eggs).toBe(0);
    expect(v.perDozen).toBeNull();
    expect(v.accessibilityLabel).toBe("December: 0 eggs, $12 spent, no cost per dozen");
  });
  it("one egg is singular; non-finite totals count as zero", () => {
    const v = monthStripValues("May", [{ date: "2026-05-01", total: 1 }], [{ category: "feed", total: Number.NaN }]);
    expect(v.eggs).toBe(1);
    expect(v.spent).toBe(0);
    expect(v.accessibilityLabel).toBe("May: 1 egg, $0 spent, $0.00 per dozen");
  });
});
