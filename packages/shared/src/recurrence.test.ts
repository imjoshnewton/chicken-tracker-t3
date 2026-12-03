import { describe, expect, it } from "bun:test";
import {
  RECURRENCE_CHOICES,
  isRecurring,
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
