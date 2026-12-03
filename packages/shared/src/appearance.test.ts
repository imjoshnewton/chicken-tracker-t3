import { describe, expect, test } from "bun:test";
import { parseAppearance, resolveScheme } from "./appearance";

describe("parseAppearance", () => {
  test("passes valid values through", () => {
    expect(parseAppearance("dark")).toBe("dark");
    expect(parseAppearance("light")).toBe("light");
    expect(parseAppearance("system")).toBe("system");
  });
  test("falls back to system", () => {
    for (const v of ["DARK", "", null, undefined, "blue"]) expect(parseAppearance(v)).toBe("system");
  });
});

describe("resolveScheme", () => {
  test("system follows the OS, defaulting to light", () => {
    expect(resolveScheme("system", "dark")).toBe("dark");
    expect(resolveScheme("system", null)).toBe("light");
  });
  test("explicit preference wins", () => {
    expect(resolveScheme("light", "dark")).toBe("light");
    expect(resolveScheme("dark", "light")).toBe("dark");
  });
});
