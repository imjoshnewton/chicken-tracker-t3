import { describe, expect, test } from "bun:test";

import { parseEggContainer } from "./egg-scene";

describe("parseEggContainer", () => {
  test("keeps a saved basket", () => expect(parseEggContainer("basket")).toBe("basket"));
  test("falls back to the carton", () => {
    for (const v of ["carton", "", "crate", null, undefined]) expect(parseEggContainer(v)).toBe("carton");
  });
});
