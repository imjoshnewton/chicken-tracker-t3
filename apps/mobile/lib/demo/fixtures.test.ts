import { describe, expect, it } from "bun:test";
import { addDaysDateOnly, addMonthsToMonth, monthOfDateOnly, type DateOnly } from "@flocknerd/shared";

import { DEMO_FLOCK_ID, demoResponse } from "./fixtures";

const today: DateOnly = "2026-12-15";
const flockId = DEMO_FLOCK_ID;
const week = { flockId, from: addDaysDateOnly(today, -6), to: addDaysDateOnly(today, 1) };

/** The most recent June that has ended by `today`, as `YYYY-06`. */
function lastCompleteJune(d: DateOnly): string {
  const year = Number(d.slice(0, 4));
  return monthOfDateOnly(d) > `${year}-06` ? `${year}-06` : `${year - 1}-06`;
}

const realisticInputs: [string, unknown][] = [
  ["flocks.getFlocks", undefined],
  ["flocks.getFlock", { flockId }],
  ["flocks.getFlockBreeds", { flockId, includeDeleted: true }],
  ["flocks.getFlockLocation", { flockId }],
  ["stats.getDailyTotals", week],
  ["stats.getRangeExpenses", week],
  ["stats.getBreedRates", week],
  ["stats.getMonthSummary", { flockId, month: monthOfDateOnly(today), today }],
  ["auth.getUser", { clerkId: "" }],
  ["auth.getUserUnreadNotifications", undefined],
  ["auth.getUserNotifications", undefined],
  ["onboarding.getState", undefined],
  ["logs.getFlockLogPage", { flockId, cursor: 0, direction: "forward" }],
  ["expenses.getFlockExpensePage", { flockId, cursor: 0, direction: "forward" }],
];

type DailyTotals = { date: string; total: number }[];
type MonthSummary = { totalEggs: number; month: string };

describe("demoResponse", () => {
  it.each(realisticInputs)("answers %s", (path, input) => {
    expect(demoResponse(path, input, today)).not.toBeUndefined();
  });

  it("has a total for each of the 7 days ending today, today's above 0", () => {
    const totals = demoResponse("stats.getDailyTotals", week, today) as DailyTotals;
    expect(totals).toHaveLength(7);
    for (const t of totals) expect(t.total).toBeGreaterThanOrEqual(0);
    const todays = totals.find((t) => t.date === today);
    expect(todays?.total ?? 0).toBeGreaterThan(0);
  });

  it("lays more in the most recent complete June than in the January before it", () => {
    const june = lastCompleteJune(today);
    const january = addMonthsToMonth(june, -5);
    const summer = demoResponse("stats.getMonthSummary", { flockId, month: june, today }, today) as MonthSummary;
    const winter = demoResponse("stats.getMonthSummary", { flockId, month: january, today }, today) as MonthSummary;
    expect(summer.month).toBe(june);
    expect(winter.totalEggs).toBeGreaterThan(0);
    expect(summer.totalEggs).toBeGreaterThan(winter.totalEggs);
  });

  it("gives identical answers for the same inputs", () => {
    for (const [path, input] of realisticInputs) {
      expect(demoResponse(path, input, today)).toEqual(demoResponse(path, input, today));
    }
  });

  it("pages History newest first, 25 to a page, with a page-number cursor", () => {
    const first = demoResponse("logs.getFlockLogPage", { flockId, cursor: 0 }, today) as {
      items: { date: string }[];
      nextCursor: number | null;
    };
    expect(first.items).toHaveLength(25);
    expect(first.nextCursor).toBe(1);
    expect(first.items[0]?.date).toBe(today);
    const dates = first.items.map((i) => i.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("returns undefined for a path it has no fixture for", () => {
    expect(demoResponse("x.y", undefined, today)).toBeUndefined();
  });
});
