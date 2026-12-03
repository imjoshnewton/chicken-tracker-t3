import { describe, expect, it } from "bun:test";

import { buildNumber } from "./build-number";

describe("buildNumber", () => {
  it("is the UTC time as YYYYMMDD.HHMMSS", () => {
    expect(buildNumber(new Date("2026-12-01T14:30:05Z"))).toBe("20261201.143005");
    expect(buildNumber(new Date("2027-01-02T03:04:05Z"))).toBe("20270102.030405");
  });
});
