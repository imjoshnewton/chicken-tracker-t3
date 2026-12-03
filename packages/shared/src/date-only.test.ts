import { describe, expect, it } from "bun:test";
import {
  addDaysDateOnly,
  addMonthsToMonth,
  daysInMonthOf,
  isMonthString,
  monthOfDateOnly,
  monthStartDateOnly,
  compareDateOnly,
  firstOfMonthDateOnly,
  firstOfNextMonthDateOnly,
  startOfWeekDateOnly,
  dateOnlyToLocalDate,
  formatDateOnly,
  isDateOnly,
  toDateOnly,
  todayDateOnly,
  utcTimestamp,
  utcTimestampToDate,
  utcTimestampToDateOnly,
} from "./date-only";

describe("date-only", () => {
  it("validates real calendar days only", () => {
    expect(isDateOnly("2026-12-02")).toBe(true);
    expect(isDateOnly("2026-02-30")).toBe(false);
    expect(isDateOnly("2026-12-2")).toBe(false);
    expect(isDateOnly("2026-12-02T00:00:00Z")).toBe(false);
  });
  it("uses the local calendar day, not UTC", () => {
    const lateEvening = new Date(2026, 11, 2, 23, 30); // local 23:30
    const justAfterMidnight = new Date(2026, 11, 3, 0, 30);
    expect(toDateOnly(lateEvening)).toBe("2026-12-02");
    expect(toDateOnly(justAfterMidnight)).toBe("2026-12-03");
    expect(todayDateOnly(lateEvening)).toBe("2026-12-02");
  });
  it("round-trips through local midnight", () => {
    const d = dateOnlyToLocalDate("2026-03-08");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 8, 0]);
    expect(toDateOnly(d)).toBe("2026-03-08");
  });
  it("adds days across month, year and DST edges", () => {
    expect(addDaysDateOnly("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysDateOnly("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDaysDateOnly("2026-03-07", 2)).toBe("2026-03-09"); // US DST starts 03-08
    expect(addDaysDateOnly("2026-04-04", 2)).toBe("2026-04-06"); // NZ DST ends 04-05
  });
  it("formats the local date", () => {
    expect(formatDateOnly("2026-12-02", "d MMM yyyy")).toBe("2 Dec 2026");
  });
  it("converts a UTC timestamp to the local day", () => {
    const local = toDateOnly(new Date(Date.UTC(2026, 11, 2, 23, 30)));
    expect(utcTimestampToDateOnly("2026-12-02 23:30:00.000")).toBe(local);
    expect(utcTimestampToDateOnly("2026-12-02 23:30:00")).toBe(local);
    expect(utcTimestampToDateOnly("")).toBeNull();
    expect(utcTimestampToDateOnly("nope")).toBeNull();
  });
  it("formats an instant as a UTC timestamp string", () => {
    expect(utcTimestamp(new Date(Date.UTC(2026, 11, 2, 23, 30, 0, 5)))).toBe("2026-12-02 23:30:00.005");
  });
  it("round-trips a UTC timestamp to the local day", () => {
    const early = new Date(2026, 11, 2, 0, 30);
    expect(utcTimestampToDateOnly(utcTimestamp(early))).toBe("2026-12-02");
    const late = new Date(2026, 11, 2, 23, 30);
    expect(utcTimestampToDateOnly(utcTimestamp(late))).toBe("2026-12-02");
  });
  it("parses a UTC timestamp string to the instant", () => {
    expect(utcTimestampToDate("2026-12-02 23:30:00.005")?.getTime()).toBe(Date.UTC(2026, 11, 2, 23, 30, 0, 5));
    expect(utcTimestampToDate("2026-12-02T23:30:00")?.getTime()).toBe(Date.UTC(2026, 11, 2, 23, 30, 0));
    expect(utcTimestampToDate("")).toBeNull();
    expect(utcTimestampToDate("2026-12-02")).toBeNull();
  });
});

describe("month and week helpers", () => {
  it("first of month", () => {
    expect(firstOfMonthDateOnly("2026-12-31")).toBe("2026-12-01");
    expect(firstOfMonthDateOnly("2026-12-01")).toBe("2026-12-01");
  });
  it("first of next month", () => {
    expect(firstOfNextMonthDateOnly("2026-12-31")).toBe("2027-01-01");
    expect(firstOfNextMonthDateOnly("2028-02-29")).toBe("2028-03-01");
    expect(firstOfNextMonthDateOnly("2026-02-28")).toBe("2026-03-01");
  });
  it("start of week is Monday", () => {
    expect(startOfWeekDateOnly("2026-11-30")).toBe("2026-11-30");
    expect(startOfWeekDateOnly("2026-11-29")).toBe("2026-11-23");
    expect(startOfWeekDateOnly("2027-01-01")).toBe("2026-12-28");
    expect(startOfWeekDateOnly("2026-03-09")).toBe("2026-03-09");
    expect(startOfWeekDateOnly("2026-04-05")).toBe("2026-03-30");
  });
  it("compares as strings", () => {
    expect(compareDateOnly("2026-01-01", "2026-01-02")).toBeLessThan(0);
    expect(compareDateOnly("2026-01-02", "2026-01-01")).toBeGreaterThan(0);
    expect(compareDateOnly("2026-01-01", "2026-01-01")).toBe(0);
  });
});

describe("months", () => {
  it("validates YYYY-MM", () => {
    expect(isMonthString("2026-11")).toBe(true);
    for (const bad of ["2026-13", "2026-00", "26-11", "2026-1", ""]) expect(isMonthString(bad)).toBe(false);
  });
  it("converts between days and months", () => {
    expect(monthOfDateOnly("2026-12-03")).toBe("2026-12");
    expect(monthStartDateOnly("2026-11")).toBe("2026-11-01");
  });
  it("adds months across years", () => {
    expect(addMonthsToMonth("2026-12", 1)).toBe("2027-01");
    expect(addMonthsToMonth("2027-01", -1)).toBe("2026-12");
    expect(addMonthsToMonth("2026-03", -14)).toBe("2025-01");
  });
  it("counts days in a month", () => {
    expect(daysInMonthOf("2028-02")).toBe(29);
    expect(daysInMonthOf("2026-02")).toBe(28);
    expect(daysInMonthOf("2026-11")).toBe(30);
    expect(daysInMonthOf("2026-12")).toBe(31);
  });
});
