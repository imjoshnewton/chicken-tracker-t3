import { describe, expect, test } from "bun:test";
import { NO_VALUE, formatPerDozen, summaryBreedRows, type BreedInfo, type MonthSummary } from "@flocknerd/shared";
import { shownSummary, summaryChart, summaryMonthFromSearch, summaryTiles } from "./summary";

const nov: MonthSummary = {
  month: "2026-11",
  from: "2026-11-01",
  to: "2026-12-01",
  days: 30,
  daysInMonth: 30,
  totalEggs: 248,
  avgPerDay: 248 / 30,
  daysLogged: 30,
  bestDay: { date: "2026-11-14", total: 13 },
  daily: [
    { date: "2026-11-02", total: 8 },
    { date: "2026-11-14", total: 13 },
  ],
  breedTotals: [
    { breedId: "r", total: 102 },
    { breedId: "c", total: 30 },
    { breedId: null, total: 9 },
  ],
  expensesByCategory: [
    { category: "feed", total: 58 },
    { category: "other", total: 13 },
  ],
  totalSpent: 71,
  perDozen: 71 / (248 / 12),
};

const empty: MonthSummary = {
  ...nov,
  totalEggs: 0,
  avgPerDay: 0,
  daysLogged: 0,
  bestDay: null,
  daily: [],
  breedTotals: [],
  expensesByCategory: [],
  totalSpent: 0,
  perDozen: null,
};

describe("summaryMonthFromSearch", () => {
  const today = "2026-12-03";
  test("a past or current month from the cron's month and year", () => {
    expect(summaryMonthFromSearch("11", "2026", today)).toBe("2026-11");
    expect(summaryMonthFromSearch("3", "2026", today)).toBe("2026-03");
    expect(summaryMonthFromSearch("12", "2026", today)).toBe("2026-12");
  });
  test("a future, malformed or missing month is the current month", () => {
    expect(summaryMonthFromSearch("1", "2027", today)).toBe("2026-12");
    expect(summaryMonthFromSearch("13", "2026", today)).toBe("2026-12");
    expect(summaryMonthFromSearch("011", "2026", today)).toBe("2026-12");
    expect(summaryMonthFromSearch("11", undefined, today)).toBe("2026-12");
    expect(summaryMonthFromSearch(undefined, undefined, today)).toBe("2026-12");
  });
  test("stops at the user's month, not the server's", () => {
    expect(summaryMonthFromSearch("12", "2026", "2026-11-30")).toBe("2026-11");
  });
});

describe("summaryChart", () => {
  test("a bar a day across the month, the best day marked, against the target", () => {
    const c = summaryChart(nov, 12, "Coop");
    expect(c.bars).toHaveLength(30);
    expect(c.bars[13]!.best).toBe(true);
    expect(c.bars[13]!.value).toBe(13);
    expect(c.bars[1]!.value).toBe(8);
    expect(c.bars[0]!.value).toBe(0);
    expect(c.bars.filter((b) => b.best)).toHaveLength(1);
    expect(c.targetRatio).toBeCloseTo(12 / (13 * 1.1), 10);
    expect(c.fromLabel).toBe("Nov 1");
    expect(c.toLabel).toBe("Nov 30");
    expect(c.label).toBe("Eggs per day in November 2026, against a target of 12");
    expect(c.description).toContain("Coop laid 248 eggs in November 2026");
  });
  test("no target: no target line and no target clause", () => {
    const c = summaryChart(nov, 0, "Coop");
    expect(c.targetRatio).toBeNull();
    expect(c.label).toBe("Eggs per day in November 2026");
  });
  test("a 31-day month has 31 bars", () => {
    const dec: MonthSummary = { ...empty, month: "2026-12", from: "2026-12-01", to: "2026-12-04", days: 3, daysInMonth: 31 };
    const c = summaryChart(dec, 12, "Coop");
    expect(c.bars).toHaveLength(31);
    expect(c.fromLabel).toBe("Dec 1");
    expect(c.toLabel).toBe("Dec 31");
  });
});

describe("shownSummary", () => {
  test("only the requested month's data", () => {
    expect(shownSummary(nov, "2026-11")).toBe(nov);
    expect(shownSummary(nov, "2026-10")).toBeNull();
    expect(shownSummary(undefined, "2026-11")).toBeNull();
  });
});

describe("summaryBreedRows with getFlockBreeds rows", () => {
  test("live and deleted-with-eggs breeds by name, Unattributed last", () => {
    const rows: BreedInfo[] = [
      { id: "r", label: "Henrietta's line", count: 6, averageProduction: 0.8, deleted: false },
      { id: "c", label: "Old breed", count: 2, averageProduction: 0.5, deleted: true },
    ];
    expect(summaryBreedRows(nov, rows).map((r) => r.label)).toEqual([
      "Henrietta's line · 6",
      "Old breed · 2",
      "Unattributed",
    ]);
  });
});

describe("summaryTiles", () => {
  test("per dozen, best day, days logged and spent", () => {
    const tiles = summaryTiles(nov);
    expect(tiles.map((t) => t.key)).toEqual(["perDozen", "bestDay", "daysLogged", "spent"]);
    expect(tiles.map((t) => t.value)).toEqual([formatPerDozen(71 / (248 / 12)), "13", "30", "$71"]);
    expect(tiles.map((t) => t.sub)).toEqual(["$71 over 20.7 dozen", "Sat, Nov 14", "of 30", "feed, other"]);
    expect(tiles.map((t) => t.variant)).toEqual(["hero", "plain", "plain", "plain"]);
    expect(tiles.map((t) => t.valueTone)).toEqual([undefined, "primary", "primary", "warm"]);
  });
  test("no eggs and nothing spent", () => {
    const tiles = summaryTiles(empty);
    expect(tiles[0]).toMatchObject({ value: NO_VALUE, sub: "no eggs yet" });
    expect(tiles[1]).toMatchObject({ value: NO_VALUE, sub: "no eggs yet" });
    expect(tiles[2]).toMatchObject({ value: "0", sub: "of 30" });
    expect(tiles[3]).toMatchObject({ value: "$0", sub: "nothing spent" });
  });
});
