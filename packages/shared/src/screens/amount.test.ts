import { describe, expect, it } from "bun:test";
import { parseAmount } from "./amount";

describe("parseAmount", () => {
  it("accepts positive amounts with up to two decimals", () => {
    expect(parseAmount("12.5")).toBe(12.5);
    expect(parseAmount(" 7 ")).toBe(7);
    expect(parseAmount(".5")).toBe(0.5);
    expect(parseAmount("0.25")).toBe(0.25);
  });
  it("rejects everything else", () => {
    for (const bad of ["0", ".", "12,50", "1.234", "1e3", "", "-3", "0.00", "abc", "1.", "1 2"]) {
      expect(parseAmount(bad)).toBeNull();
    }
  });
});
