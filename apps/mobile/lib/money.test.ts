import { describe, expect, it } from "bun:test";
import { NO_VALUE, categoryLabel, formatMoney, formatPerDay, formatPerDozen, formatTarget, spokenValue } from "./money";

describe("formatMoney", () => {
  it("whole rounds to dollars", () => {
    expect(formatMoney(71.4, { whole: true })).toBe("$71");
    expect(formatMoney(71.5, { whole: true })).toBe("$72");
    expect(formatMoney(1204.2, { whole: true })).toBe("$1,204");
    expect(formatMoney(0, { whole: true })).toBe("$0");
  });
  it("drops .00 only", () => {
    expect(formatMoney(29)).toBe("$29");
    expect(formatMoney(12.5)).toBe("$12.50");
    expect(formatMoney(12.34)).toBe("$12.34");
    expect(formatMoney(1204.5)).toBe("$1,204.50");
  });
});

describe("formatPerDozen", () => {
  it("two decimals or a dash", () => {
    expect(formatPerDozen(3.4286)).toBe("$3.43");
    expect(formatPerDozen(3)).toBe("$3.00");
    expect(formatPerDozen(null)).toBe("–");
  });
});

describe("spokenValue", () => {
  it("reads the dash placeholder as none, and anything else as written", () => {
    expect(NO_VALUE).toBe("–");
    expect(spokenValue(formatPerDozen(null))).toBe("none");
    expect(spokenValue("$3.43")).toBe("$3.43");
    expect(spokenValue("42%")).toBe("42%");
  });
});

describe("formatPerDay / formatTarget", () => {
  it("one decimal per day", () => {
    expect(formatPerDay(8.333)).toBe("8.3");
    expect(formatPerDay(0)).toBe("0.0");
  });
  it("target integer as is, else one decimal", () => {
    expect(formatTarget(12)).toBe("12");
    expect(formatTarget(12.46)).toBe("12.5");
  });
});

describe("categoryLabel", () => {
  it("uses the option label, else the raw value", () => {
    expect(categoryLabel("feed")).toBe("Feed");
    expect(categoryLabel("mystery")).toBe("mystery");
  });
});
