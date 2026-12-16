import { describe, expect, it } from "bun:test";
import type { RouterOutputs } from "@flocknerd/api";
import {
  addDaysDateOnly,
  choresForToday,
  monthOfDateOnly,
  type DateOnly,
} from "@flocknerd/shared";

import { choreSchedule } from "../wide";
import { DEMO_FLOCK_ID, demoResponse } from "./fixtures";
import { demoToday } from "./today";

/** The real clock of a capture in December, and the spring day demo mode pins "today" to. */
const now = new Date(2026, 11, 15, 10);
const today: DateOnly = demoToday(now);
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
type MonthSummary = { totalEggs: number; month: string; daysLogged: number };

describe("demoResponse", () => {
  it.each(realisticInputs)("answers %s", (path, input) => {
    expect(demoResponse(path, input, today)).not.toBeUndefined();
  });

  it("has eggs on each of the 6 days before today and none logged today", () => {
    const totals = demoResponse("stats.getDailyTotals", week, today) as DailyTotals;
    const byDate = new Map(totals.map((t) => [t.date, t.total]));
    for (let ago = 1; ago <= 6; ago++) expect(byDate.get(addDaysDateOnly(today, -ago)) ?? 0).toBeGreaterThan(0);
    expect(byDate.get(today) ?? 0).toBe(0);
  });

  it("covers all of the most recent complete June, which lays more than the January before today", () => {
    expect(today).toBe("2026-05-15");
    const june = lastCompleteJune(today);
    expect(june).toBe("2025-06");
    // The January before June 2025 is outside the 430-day window, so the comparison is with the one in it.
    const january = `${today.slice(0, 4)}-01`;
    const summer = demoResponse("stats.getMonthSummary", { flockId, month: june, today }, today) as MonthSummary;
    const winter = demoResponse("stats.getMonthSummary", { flockId, month: january, today }, today) as MonthSummary;
    expect(summer.daysLogged).toBe(30);
    expect(winter.daysLogged).toBe(31);
    expect(summer.totalEggs).toBeGreaterThan(winter.totalEggs);
  });

  it("shows one chore due on Today's pinned day and nothing overdue on the flock's real-clock schedule", () => {
    const flock = demoResponse("flocks.getFlock", { flockId }, today, now) as RouterOutputs["flocks"]["getFlock"];
    const todays = choresForToday(flock.tasks, today);
    expect(todays.map((c) => [c.task.title, c.state])).toEqual([["Change the water", "due"]]);
    const schedule = choreSchedule(flock.tasks, now);
    expect(schedule.map((r) => r.title)).toEqual(["Change the water", "Clean the coop"]);
    expect(schedule.some((r) => r.overdue)).toBe(false);
    expect(schedule[0]?.next).toStartWith("Next: tomorrow");
  });

  it("gives identical answers for the same inputs", () => {
    for (const [path, input] of realisticInputs) {
      expect(demoResponse(path, input, today, now)).toEqual(demoResponse(path, input, today, now));
    }
  });

  it("pages History newest first, 25 to a page, with a page-number cursor", () => {
    const first = demoResponse("logs.getFlockLogPage", { flockId, cursor: 0 }, today) as {
      items: { date: string }[];
      nextCursor: number | null;
    };
    expect(first.items).toHaveLength(25);
    expect(first.nextCursor).toBe(1);
    expect(first.items[0]?.date).toBe(addDaysDateOnly(today, -1));
    const dates = first.items.map((i) => i.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("returns undefined for a path it has no fixture for", () => {
    expect(demoResponse("x.y", undefined, today)).toBeUndefined();
  });
});
