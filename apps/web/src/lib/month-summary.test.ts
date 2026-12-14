import { describe, expect, test } from "bun:test";
import { averageTarget, summaryAverageTarget } from "@flocknerd/shared";
import { monthRange, summarizeMonth } from "./month-summary";

const none = { daily: [], breeds: [], categories: [] };

describe("monthRange", () => {
  test("a past month runs to the first of the next month, across the year", () => {
    expect(monthRange("2026-12", "2027-01-05")).toEqual({ from: "2026-12-01", to: "2027-01-01" });
  });

  test("the month in progress ends the day after today", () => {
    expect(monthRange("2026-12", "2026-12-03")).toEqual({ from: "2026-12-01", to: "2026-12-04" });
  });
});

describe("summarizeMonth", () => {
  test("a finished month averages over all its days", () => {
    const daily = Array.from({ length: 30 }, (_, i) => ({
      date: `2026-11-${String(i + 1).padStart(2, "0")}`,
      total: 8,
    }));
    daily[13] = { date: "2026-11-14", total: 13 };
    daily[20] = { date: "2026-11-21", total: 13 };
    daily[0] = { date: "2026-11-01", total: 6 };
    const s = summarizeMonth("2026-11", "2026-12-03", {
      daily: [...daily].reverse(),
      breeds: [{ breedId: null, total: 248 }],
      categories: [
        { category: "other", total: 13 },
        { category: "feed", total: 58 },
      ],
    });
    expect(s.totalEggs).toBe(248);
    expect(s.days).toBe(30);
    expect(s.daysInMonth).toBe(30);
    expect(s.from).toBe("2026-11-01");
    expect(s.to).toBe("2026-12-01");
    expect(s.avgPerDay).toBeCloseTo(8.27, 2);
    expect(s.daysLogged).toBe(30);
    expect(s.bestDay).toEqual({ date: "2026-11-21", total: 13 });
    expect(s.daily[0]?.date).toBe("2026-11-01");
    expect(s.totalSpent).toBe(71);
    expect(s.perDozen).toBeCloseTo(3.435, 3);
    expect(s.expensesByCategory.map((c) => c.category)).toEqual(["feed", "other"]);
  });

  test("the month in progress averages over the days through today", () => {
    const s = summarizeMonth("2026-12", "2026-12-03", {
      ...none,
      daily: [
        { date: "2026-12-01", total: 5 },
        { date: "2026-12-02", total: 7 },
        { date: "2026-12-03", total: 8 },
      ],
    });
    expect(s.days).toBe(3);
    expect(s.daysInMonth).toBe(31);
    expect(s.totalEggs).toBe(20);
    expect(s.avgPerDay).toBeCloseTo(6.67, 2);
  });

  test("February in a leap year has 29 days", () => {
    expect(summarizeMonth("2028-02", "2028-03-10", none).days).toBe(29);
  });

  test("no logs", () => {
    const s = summarizeMonth("2026-11", "2026-12-03", none);
    expect(s.totalEggs).toBe(0);
    expect(s.bestDay).toBeNull();
    expect(s.avgPerDay).toBe(0);
    expect(s.perDozen).toBeNull();
    expect(s.daysLogged).toBe(0);
    expect(s.totalSpent).toBe(0);
  });

  test("a zero-egg log counts as logged but is never the best day", () => {
    const s = summarizeMonth("2026-11", "2026-12-03", {
      ...none,
      daily: [{ date: "2026-11-05", total: 0 }],
    });
    expect(s.daysLogged).toBe(1);
    expect(s.bestDay).toBeNull();
  });
});

describe("summary target range matches the days avgPerDay divides by", () => {
  const breeds = [{ count: 10, averageProduction: 0.8 }];
  const reads = { daily: [], breeds: [], categories: [] };
  const daysIn = (from: string, to: string) => {
    let n = 0;
    for (let d = new Date(from + "T00:00:00Z"); d < new Date(to + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) n++;
    return n;
  };
  test("current month on the 10th covers 10 days", () => {
    const s = summarizeMonth("2026-12", "2026-12-10", reads);
    expect(daysIn(s.from, s.to)).toBe(10);
    expect(s.days).toBe(10);
    expect(summaryAverageTarget(s, breeds, 45)).toBe(averageTarget(breeds, "2026-12-01", "2026-12-11", 45));
  });
  test("past month covers the whole month", () => {
    const s = summarizeMonth("2026-11", "2026-12-10", reads);
    expect(daysIn(s.from, s.to)).toBe(s.days);
    expect(s.days).toBe(30);
  });
});
