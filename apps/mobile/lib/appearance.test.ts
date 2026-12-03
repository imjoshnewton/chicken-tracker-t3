import { describe, expect, it } from "bun:test";
import { parseAppearance, resolveScheme } from "./appearance";

describe("parseAppearance", () => {
  it("keeps valid values", () => {
    for (const v of ["system", "light", "dark"] as const) expect(parseAppearance(v)).toBe(v);
  });
  it("falls back to system for missing or unknown values", () => {
    for (const v of [null, undefined, "", "Dark", "auto", "{}"]) expect(parseAppearance(v)).toBe("system");
  });
});

describe("resolveScheme", () => {
  it("follows the OS for system", () => {
    expect(resolveScheme("system", "dark")).toBe("dark");
    expect(resolveScheme("system", "light")).toBe("light");
  });
  it("treats an unknown OS scheme as light", () => {
    expect(resolveScheme("system", null)).toBe("light");
    expect(resolveScheme("system", undefined)).toBe("light");
  });
  it("an explicit choice wins over the OS", () => {
    expect(resolveScheme("light", "dark")).toBe("light");
    expect(resolveScheme("dark", "light")).toBe("dark");
  });
});
