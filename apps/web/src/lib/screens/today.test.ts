import { describe, expect, test } from "bun:test";
import {
  NO_VALUE,
  addDaysDateOnly,
  trendStats,
  trendsSummary,
  trendsWindow,
  type DateOnly,
} from "@flocknerd/shared";
import { breedInfoFrom, parseHeroCount, todaySubtitle, todayTiles, weekMeta } from "./today";

describe("todaySubtitle", () => {
  test("weekday, month and day, then the hens", () => {
    expect(todaySubtitle("2026-12-01", 16)).toBe("Tuesday, December 1 · 16 hens");
  });

  test("one hen", () => {
    expect(todaySubtitle("2026-12-01", 1)).toBe("Tuesday, December 1 · 1 hen");
  });

  test("no hens: the date only", () => {
    expect(todaySubtitle("2026-12-01", 0)).toBe("Tuesday, December 1");
  });
});

describe("parseHeroCount", () => {
  test("digits", () => {
    expect(parseHeroCount("12")).toBe(12);
    expect(parseHeroCount(" 7 ")).toBe(7);
  });

  test("empty is 0", () => {
    expect(parseHeroCount("")).toBe(0);
    expect(parseHeroCount("   ")).toBe(0);
  });

  test("clamped to 999", () => {
    expect(parseHeroCount("1500")).toBe(999);
  });

  test("anything else is rejected", () => {
    expect(parseHeroCount("-3")).toBeNull();
    expect(parseHeroCount("2.5")).toBeNull();
    expect(parseHeroCount("x")).toBeNull();
    expect(parseHeroCount("1e3")).toBeNull();
  });
});

describe("breedInfoFrom", () => {
  test("maps name to label and keeps deleted", () => {
    expect(
      breedInfoFrom([
        { id: "b1", name: "Rhode Island Red", count: 6, averageProduction: 0.8, deleted: false },
        { id: "b2", name: "Gone", count: 2, averageProduction: 0.5, deleted: true },
      ]),
    ).toEqual([
      { id: "b1", label: "Rhode Island Red", count: 6, averageProduction: 0.8, deleted: false },
      { id: "b2", label: "Gone", count: 2, averageProduction: 0.5, deleted: true },
    ]);
  });
});

describe("todayTiles through the shared Trends helpers", () => {
  const today: DateOnly = "2026-12-03";
  const w = trendsWindow("30d", today);

  // 30 days of 8 eggs, plus 8 more on today: 248 in the window. One row before the window is ignored.
  const rows = [
    ...Array.from({ length: 30 }, (_, i) => ({ date: addDaysDateOnly(w.from, i), total: 8 })),
    { date: today, total: 8 },
    { date: addDaysDateOnly(w.from, -1), total: 50 },
  ];
  const expenses = [
    { category: "feed", total: 58 },
    { category: "other", total: 13 },
  ];

  test("the window ends before tomorrow", () => {
    expect(w.to).toBe("2026-12-04");
    expect(w.from).toBe("2026-11-04");
  });

  test("per dozen, spent, lay rate", () => {
    const tiles = todayTiles(trendStats(trendsSummary(rows, w), expenses, 16));
    expect(tiles.map((t) => t.key)).toEqual(["perDozen", "spent", "layRate"]);
    // 71 / (248 / 12) = 3.4355…
    expect(tiles.map((t) => t.value)).toEqual(["$3.44", "$71", "52%"]);
    expect(tiles[0]).toMatchObject({ label: "Per dozen", sub: "last 30 days", variant: "hero" });
    expect(tiles[1]).toMatchObject({ label: "Spent", sub: "last 30 days", variant: "plain", valueTone: "warm" });
    expect(tiles[2]).toMatchObject({ label: "Lay rate", sub: "per hen a day", variant: "plain", valueTone: "primary" });
  });

  test("no eggs: per dozen has no value", () => {
    const tiles = todayTiles(trendStats(trendsSummary([], w), expenses, 16));
    expect(tiles[0]!.value).toBe(NO_VALUE);
    expect(tiles[2]!.value).toBe("0%");
  });

  test("no hens: lay rate has no value", () => {
    const tiles = todayTiles(trendStats(trendsSummary(rows, w), expenses, 0));
    expect(tiles[2]!.value).toBe(NO_VALUE);
  });

  test("no expenses: spent is $0", () => {
    const tiles = todayTiles(trendStats(trendsSummary(rows, w), [], 16));
    expect(tiles[1]!.value).toBe("$0");
    expect(tiles[0]!.value).toBe("$0.00");
  });
});

describe("weekMeta", () => {
  test("percent of breed target", () => {
    expect(weekMeta(69)).toBe("69% of breed target");
    expect(weekMeta(0)).toBe("0% of breed target");
  });

  test("no target: nothing", () => {
    expect(weekMeta(null)).toBeNull();
  });
});
