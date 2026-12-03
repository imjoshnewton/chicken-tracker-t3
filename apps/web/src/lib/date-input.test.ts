import { describe, expect, test } from "bun:test";
import { dateInput, dateRangeInput, toDbDate, utcTimestamp } from "./date-input";

describe("date-input", () => {
  test("toDbDate returns a date-only string unchanged", () => {
    expect(toDbDate("2026-12-02")).toBe("2026-12-02");
  });

  test("toDbDate formats a Date as before", () => {
    expect(toDbDate(new Date(2026, 11, 2, 15, 4, 5, 6))).toBe("2026-12-02 15:04:05.006");
  });

  test("utcTimestamp formats in UTC", () => {
    expect(utcTimestamp(new Date(Date.UTC(2026, 11, 2, 23, 30, 0, 5)))).toBe(
      "2026-12-02 23:30:00.005",
    );
  });

  test("dateInput rejects an impossible date", () => {
    expect(dateInput.safeParse("2026-02-30").success).toBe(false);
  });

  test("dateInput accepts a date-only string and a Date", () => {
    expect(dateInput.safeParse("2026-12-02").success).toBe(true);
    expect(dateInput.safeParse(new Date()).success).toBe(true);
  });

  test("dateRangeInput requires from before to and valid dates", () => {
    expect(dateRangeInput.safeParse({ flockId: "f", from: "2026-12-01", to: "2026-12-01" }).success).toBe(false);
    expect(dateRangeInput.safeParse({ flockId: "f", from: "2026-12-01", to: "2027-01-01" }).success).toBe(true);
    expect(dateRangeInput.safeParse({ flockId: "f", from: "2026-02-30", to: "2027-01-01" }).success).toBe(false);
  });
});
