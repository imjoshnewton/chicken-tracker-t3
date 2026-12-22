import { describe, expect, test } from "bun:test";

import { eggsShown, parseEggContainer } from "./egg-scene";

describe("parseEggContainer", () => {
  test("keeps a saved basket", () => expect(parseEggContainer("basket")).toBe("basket"));
  test("falls back to the carton", () => {
    for (const v of ["carton", "", "crate", null, undefined]) expect(parseEggContainer(v)).toBe("carton");
  });
});

describe("eggsShown", () => {
  test("before the first log, only the draft", () => expect(eggsShown({ todayTotal: 0, count: 7 })).toBe(7));
  test("adding more sits on top of what is logged", () => expect(eggsShown({ todayTotal: 7, count: 2 })).toBe(9));
  test("just logged: the draft is back at 0, so nothing is counted twice", () =>
    expect(eggsShown({ todayTotal: 7, count: 0 })).toBe(7));
  test("never negative", () => expect(eggsShown({ todayTotal: -1, count: -3 })).toBe(0));
});
