import { describe, expect, it } from "bun:test";
import {
  RECURRENCE_CHOICES,
  isRecurring,
  nextDueAfter,
  nextDueTimestamp,
  normalizeRecurrence,
} from "./recurrence";

describe("normalizeRecurrence", () => {
  it("passes the four stored values through", () => {
    expect(normalizeRecurrence("daily")).toBe("daily");
    expect(normalizeRecurrence("weekly")).toBe("weekly");
    expect(normalizeRecurrence("monthly")).toBe("monthly");
    expect(normalizeRecurrence("yearly")).toBe("yearly");
  });

  it("maps everything else to never", () => {
    for (const raw of ["never", "", null, undefined, "Daily", "fortnightly"]) {
      expect(normalizeRecurrence(raw)).toBe("");
    }
  });
});

describe("isRecurring", () => {
  it("is true only for the four values", () => {
    expect(isRecurring("yearly")).toBe(true);
    expect(isRecurring("never")).toBe(false);
    expect(isRecurring("")).toBe(false);
    expect(isRecurring(null)).toBe(false);
  });
});

describe("RECURRENCE_CHOICES", () => {
  it("lists Never first with the empty value", () => {
    expect(RECURRENCE_CHOICES.map((c) => c.value)).toEqual(["", "daily", "weekly", "monthly", "yearly"]);
    expect(RECURRENCE_CHOICES[0]?.label).toBe("Never");
  });
});

describe("nextDueTimestamp", () => {
  const cases: [string, "daily" | "weekly" | "monthly" | "yearly", string][] = [
    ["2026-12-03 07:00:00.000", "daily", "2026-12-04 07:00:00.000"],
    ["2026-12-31 23:30:00", "weekly", "2027-01-07 23:30:00.000"],
    ["2027-01-31 15:00:00.000", "monthly", "2027-02-28 15:00:00.000"],
    ["2028-01-31 15:00:00.000", "monthly", "2028-02-29 15:00:00.000"],
    ["2028-02-29 15:00:00.000", "yearly", "2029-02-28 15:00:00.000"],
    ["2027-02-28 15:00:00.000", "yearly", "2028-02-28 15:00:00.000"],
    ["2026-03-08 09:30:00.000", "daily", "2026-03-09 09:30:00.000"],
  ];

  for (const [stored, recurrence, expected] of cases) {
    it(`${stored} ${recurrence} -> ${expected}`, () => {
      expect(nextDueTimestamp(stored, recurrence)).toBe(expected);
    });
  }

  it("throws on an unreadable timestamp", () => {
    expect(() => nextDueTimestamp("garbage", "daily")).toThrow();
  });
});

describe("nextDueAfter", () => {
  const now = new Date("2026-12-04T03:55:00.000Z");

  it("a chore that isn't overdue moves one step, as before", () => {
    expect(nextDueAfter("2026-12-04 15:05:00.000", "daily", now)).toBe("2026-12-05 15:05:00.000");
  });

  it("a chore overdue by years jumps to its first time after now, keeping the time of day", () => {
    expect(nextDueAfter("2022-08-16 15:05:25.849", "daily", now)).toBe("2026-12-04 15:05:25.849");
    expect(nextDueAfter("2022-09-10 15:04:17.233", "weekly", now)).toBe("2026-12-05 15:04:17.233");
    expect(nextDueAfter("2023-02-15 15:06:19.990", "monthly", now)).toBe("2026-12-15 15:06:19.990");
    expect(nextDueAfter("2022-08-15 15:06:19.990", "yearly", now)).toBe("2027-08-15 15:06:19.990");
  });

  it("is never at or before now", () => {
    const at = new Date("2026-12-04T15:05:00.000Z");
    expect(nextDueAfter("2026-12-03 15:05:00.000", "daily", at)).toBe("2026-12-05 15:05:00.000");
  });

  it("steps months from the original day, so a clamp doesn't drift", () => {
    // Due Jan 31; a month-by-month walk would clamp to the 28th and stay there.
    expect(nextDueAfter("2027-01-31 12:00:00.000", "monthly", new Date("2027-03-02T00:00:00.000Z"))).toBe(
      "2027-03-31 12:00:00.000",
    );
    expect(nextDueAfter("2028-02-29 12:00:00.000", "yearly", new Date("2028-03-01T00:00:00.000Z"))).toBe(
      "2029-02-28 12:00:00.000",
    );
    expect(nextDueAfter("2028-02-29 12:00:00.000", "yearly", new Date("2031-06-01T00:00:00.000Z"))).toBe(
      "2032-02-29 12:00:00.000",
    );
  });

  it("throws on an unreadable timestamp", () => {
    expect(() => nextDueAfter("garbage", "daily", now)).toThrow();
  });
});
