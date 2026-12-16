import { describe, expect, it } from "bun:test";
import { averageTarget } from "../season";
import {
  monthStepper,
  monthTitle,
  spendingRows,
  spendingTotal,
  summaryAverageTarget,
  summaryBreedRows,
  summaryHeadline,
  summaryMonthParam,
  summaryShareText,
  summaryStripItems,
  type MonthSummary,
} from "./summary";

const nov: MonthSummary = {
  month: "2026-11",
  from: "2026-11-01",
  to: "2026-12-01",
  days: 30,
  daysInMonth: 30,
  totalEggs: 248,
  avgPerDay: 248 / 30,
  daysLogged: 30,
  bestDay: { date: "2026-11-21", total: 13 },
  daily: [],
  breedTotals: [{ breedId: "a", total: 120 }],
  expensesByCategory: [
    { category: "feed", total: 58 },
    { category: "other", total: 13 },
  ],
  totalSpent: 71,
  perDozen: 3.4286,
};
const empty: MonthSummary = {
  ...nov,
  totalEggs: 0,
  avgPerDay: 0,
  daysLogged: 0,
  bestDay: null,
  breedTotals: [],
  expensesByCategory: [],
  totalSpent: 0,
  perDozen: null,
};

describe("summaryMonthParam", () => {
  const today = "2026-12-03";
  it("accepts a valid past or current month, else the current month", () => {
    expect(summaryMonthParam("2026-11", today)).toBe("2026-11");
    expect(summaryMonthParam(["2026-11"], today)).toBe("2026-11");
    expect(summaryMonthParam("2027-01", today)).toBe("2026-12");
    expect(summaryMonthParam("2026-13", today)).toBe("2026-12");
    expect(summaryMonthParam(undefined, today)).toBe("2026-12");
    expect(summaryMonthParam([], today)).toBe("2026-12");
  });
});

describe("monthTitle and monthStepper", () => {
  it("titles the month", () => {
    expect(monthTitle("2026-11")).toBe("November 2026");
  });
  it("has no next in the current month", () => {
    const s = monthStepper("2026-12", "2026-12-03");
    expect(s.next).toBeNull();
    expect(s.prev.label).toBe("Nov");
    expect(s.prev.accessibilityLabel).toBe("Previous month, November 2026");
  });
  it("steps across years", () => {
    expect(monthStepper("2026-01", "2026-12-03").prev.month).toBe("2025-12");
    const s = monthStepper("2026-11", "2026-12-03");
    expect(s.next).toEqual({ month: "2026-12", label: "Dec", accessibilityLabel: "Next month, December 2026" });
    expect(s.prev.accessibilityLabel).toBe("Previous month, October 2026");
  });
});

describe("summaryHeadline", () => {
  it("reads against the target", () => {
    const h = summaryHeadline(nov, "Main Coop", 12);
    expect(h.caption).toBe("Main Coop laid");
    expect(h.total).toBe("248");
    expect(h.line).toBe("8.3 a day, 69% of the breed target of 12");
    expect(h.accessibilityLabel).toBe("Main Coop laid 248 eggs in November 2026, 8.3 a day, 69% of the breed target of 12");
  });
  it("drops the target part when there is none", () => {
    expect(summaryHeadline(nov, "Main Coop", 0).line).toBe("8.3 a day");
  });
});

describe("summaryStripItems", () => {
  it("shows best day, days logged and per dozen", () => {
    const items = summaryStripItems(nov);
    expect(items.map(i => i.value)).toEqual(["13", "30 of 30", "$3.43"]);
    expect(items[2]!.tone).toBe("action");
  });
  it("dashes with nothing logged", () => {
    expect(summaryStripItems(empty).map(i => i.value)).toEqual(["–", "0 of 30", "–"]);
  });
});

describe("spending", () => {
  it("builds rows and a total", () => {
    const rows = spendingRows(nov);
    expect(rows.map(r => r.label)).toEqual(["Feed", "Other"]);
    expect(rows.map(r => r.value)).toEqual(["$58", "$13"]);
    expect(rows[0]!.ratio).toBeCloseTo(0.817, 3);
    expect(rows[1]!.ratio).toBeCloseTo(0.183, 3);
    expect(rows.map(r => r.tone)).toEqual(["warm", "warmSoft"]);
    expect(rows[0]!.accessibilityLabel).toBe("Feed, $58");
    expect(spendingTotal(nov)).toBe("$71 total");
  });
  it("has zero ratios with no spend", () => {
    const rows = spendingRows({ ...empty, expensesByCategory: [{ category: "feed", total: 0 }] });
    expect(rows[0]!.ratio).toBe(0);
  });
});

describe("summaryBreedRows", () => {
  it("delegates to the breed rate rows", () => {
    const rows = summaryBreedRows(nov, [{ id: "a", label: "Rhode Island Red", count: 6, averageProduction: 0.75, deleted: false }]);
    expect(rows[0]!.perDay).toBeCloseTo(4, 5);
  });
});

describe("summaryShareText", () => {
  it("shares the full month", () => {
    expect(summaryShareText(nov, "Main Coop", 12)).toBe(
      "Main Coop, November 2026: 248 eggs, 8.3 a day (69% of the breed target of 12). Best day: 13 eggs on Nov 21. 30 of 30 days logged. Spent $71, $3.43 per dozen.",
    );
  });
  it("omits the target", () => {
    expect(summaryShareText(nov, "Main Coop", 0)).toContain("8.3 a day. Best day");
  });
  it("handles no eggs", () => {
    expect(summaryShareText(empty, "Main Coop", 12)).toBe("Main Coop, November 2026: no eggs logged.");
    expect(summaryShareText({ ...empty, totalSpent: 12.5 }, "Main Coop", 12)).toBe(
      "Main Coop, November 2026: no eggs logged. Spent $13.",
    );
  });
});

describe("summaryAverageTarget", () => {
  const breeds = [{ count: 10, averageProduction: 0.8 }];
  it("averages a past month over the whole month", () => {
    expect(summaryAverageTarget(nov, breeds, 45)).toBe(averageTarget(breeds, "2026-11-01", "2026-12-01", 45));
  });
  it("averages the current month over 1st..today only (the days avgPerDay divides by)", () => {
    // On the 10th the summary covers [Dec 1, Dec 11): 10 days.
    const dec10 = { from: "2026-12-01", to: "2026-12-11" };
    const got = summaryAverageTarget(dec10, breeds, 45);
    expect(got).toBe(averageTarget(breeds, "2026-12-01", "2026-12-11", 45));
    expect(got).not.toBe(averageTarget(breeds, "2026-12-01", "2027-01-01", 45));
    // Ten days of a flat constant would average to that constant; a seasonal one differs from the full month.
  });
});
