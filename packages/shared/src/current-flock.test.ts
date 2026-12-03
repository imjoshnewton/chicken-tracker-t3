import { describe, expect, test } from "bun:test";
import { resolveCurrentFlockId } from "./current-flock";

const flocks = [{ id: "a" }, { id: "b" }];

describe("resolveCurrentFlockId", () => {
  test("selected beats default", () => expect(resolveCurrentFlockId(flocks, "a", "b")).toBe("b"));
  test("unknown selected falls to default", () => expect(resolveCurrentFlockId(flocks, "a", "zz")).toBe("a"));
  test("unknown default, no selection, falls to first", () => expect(resolveCurrentFlockId(flocks, "gone", null)).toBe("a"));
  test("no flocks gives null", () => expect(resolveCurrentFlockId([], "a", "b")).toBeNull());
  test("empty selected counts as none", () => expect(resolveCurrentFlockId(flocks, "b", "")).toBe("b"));
});
