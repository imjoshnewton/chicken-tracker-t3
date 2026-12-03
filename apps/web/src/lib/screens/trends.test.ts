import { describe, expect, test } from "bun:test";
import {
  NO_VALUE,
  addDaysDateOnly,
  trendChartA11y,
  trendStats,
  trendsSummary,
  trendsWindow,
  type DateOnly,
} from "@flocknerd/shared";
import { spendingRows, trendChartLabel, trendTiles } from "./trends";

describe("spendingRows", () => {
  test("shares of the range's total, largest first, zero totals dropped", () => {
    const rows = spendingRows([
      { category: "feed", total: 58 },
      { category: "other", total: 13 },
      { category: "medication", total: 0 },
    ]);
    expect(rows.map((r) => r.label)).toEqual(["Feed", "Other"]);
    expect(rows.map((r) => r.value)).toEqual(["$58", "$13"]);
    expect(rows[0]!.ratio).toBeCloseTo(58 / 71, 10);
    expect(rows[1]!.ratio).toBeCloseTo(13 / 71, 10);
    expect(rows.map((r) => r.tone)).toEqual(["warm", "primary"]);
    expect(rows.map((r) => r.key)).toEqual(["feed", "other"]);
  });

  test("sorted by total whatever the input order; tones cycle warm, primary, alt", () => {
    const rows = spendingRows([
      { category: "other", total: 5 },
      { category: "bedding", total: 10 },
      { category: "feed", total: 40 },
      { category: "medication", total: 2 },
    ]);
    expect(rows.map((r) => r.key)).toEqual(["feed", "bedding", "other", "medication"]);
    expect(rows.map((r) => r.tone)).toEqual(["warm", "primary", "alt", "warm"]);
  });

  test("equal totals are ordered by label", () => {
    const rows = spendingRows([
      { category: "other", total: 10 },
      { category: "feed", total: 10 },
    ]);
    expect(rows.map((r) => r.label)).toEqual(["Feed", "Other"]);
    expect(rows.map((r) => r.ratio)).toEqual([0.5, 0.5]);
  });

  test("no rows", () => {
    expect(spendingRows([])).toEqual([]);
  });

  test("non-finite and negative totals are dropped", () => {
    const rows = spendingRows([
      { category: "feed", total: Number.NaN },
      { category: "other", total: 20 },
      { category: "bedding", total: Number.POSITIVE_INFINITY },
      { category: "medication", total: -4 },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ key: "other", label: "Other", value: "$20", ratio: 1, tone: "warm" });
  });
});

describe("trendTiles through the shared Trends helpers", () => {
  const today: DateOnly = "2026-11-30";
  const w = trendsWindow("30d", today);
  // The mockup's 30 days: 248 eggs, 13 on Nov 14 the best.
  const perDay = [7, 8, 9, 8, 6, 9, 10, 8, 7, 9, 8, 10, 9, 13, 8, 7, 9, 8, 6, 8, 8, 7, 8, 9, 10, 8, 7, 8, 8, 8];
  const rows = perDay.map((total, i) => ({ date: addDaysDateOnly(w.from, i), total }));
  const expenses = [
    { category: "feed", total: 58 },
    { category: "other", total: 13 },
  ];

  test("the window is November", () => {
    expect(w.from).toBe("2026-11-01");
    expect(w.to).toBe("2026-12-01");
  });

  test("per dozen, spent, lay rate, best day", () => {
    const summary = trendsSummary(rows, w);
    expect(summary.total).toBe(248);
    expect(summary.bestDay).toEqual({ date: "2026-11-14", total: 13 });
    const tiles = trendTiles(summary, trendStats(summary, expenses, 16));
    expect(tiles.map((t) => t.key)).toEqual(["perDozen", "spent", "layRate", "bestDay"]);
    // 71 / (248 / 12) = 3.4355…, so $3.44 (the mockup's $3.43 truncates).
    expect(tiles[0]).toMatchObject({
      label: "Per dozen",
      value: "$3.44",
      sub: "$71 over 20.7 dozen",
      variant: "hero",
    });
    expect(tiles[1]).toMatchObject({
      label: "Spent",
      value: "$71",
      sub: "feed, other",
      variant: "plain",
      valueTone: "warm",
    });
    expect(tiles[2]).toMatchObject({
      label: "Lay rate",
      value: "52%",
      sub: "per hen a day",
      variant: "plain",
      valueTone: "primary",
    });
    expect(tiles[3]).toMatchObject({
      label: "Best day",
      value: "13",
      sub: "Sat, Nov 14",
      variant: "plain",
      valueTone: "primary",
    });
  });

  test("no eggs: no per dozen and no best day", () => {
    const summary = trendsSummary([], w);
    const tiles = trendTiles(summary, trendStats(summary, expenses, 16));
    expect(tiles[0]).toMatchObject({ value: NO_VALUE, sub: "no eggs yet" });
    expect(tiles[2]!.value).toBe("0%");
    expect(tiles[3]).toMatchObject({ value: NO_VALUE, sub: "no eggs yet" });
  });

  test("zero-egg logs only: still no best day", () => {
    const zeros = [{ date: addDaysDateOnly(w.from, 3), total: 0 }];
    const summary = trendsSummary(zeros, w);
    const tiles = trendTiles(summary, trendStats(summary, [], 16));
    expect(tiles[3]).toMatchObject({ value: NO_VALUE, sub: "no eggs yet" });
  });

  test("nothing spent", () => {
    const summary = trendsSummary(rows, w);
    const tiles = trendTiles(summary, trendStats(summary, [], 16));
    expect(tiles[1]).toMatchObject({ value: "$0", sub: "nothing spent" });
    expect(tiles[0]).toMatchObject({ value: "$0.00", sub: "$0 over 20.7 dozen" });
  });

  test("no hens: lay rate has no value", () => {
    const summary = trendsSummary(rows, w);
    const tiles = trendTiles(summary, trendStats(summary, expenses, 0));
    expect(tiles[2]!.value).toBe(NO_VALUE);
  });

  test("trendChartLabel: the canvas name and its hidden description", () => {
    const summary = trendsSummary(rows, w);
    const a = trendChartLabel(trendChartA11y("30d", summary, 12));
    expect(a.label).toBe("Eggs per day for the last 30 days, against a target of 12");
    expect(a.description.startsWith("248 eggs")).toBe(true);
  });
});
