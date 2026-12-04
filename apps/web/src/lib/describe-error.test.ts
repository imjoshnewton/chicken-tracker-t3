import { describe, expect, test } from "bun:test";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { describeError } from "./describe-error";

describe("describeError", () => {
  test("an error is its name and message", () => {
    expect(describeError(new TypeError("bad"))).toBe("TypeError: bad");
  });

  test("anything else is its string form", () => {
    expect(describeError("plain")).toBe("plain");
    expect(describeError(undefined)).toBe("undefined");
  });

  test("a failed query keeps its SQL but never its parameters, and names its cause", () => {
    const cause = Object.assign(new Error("deadlock detected"), { name: "PostgresError" });
    const error = new DrizzleQueryError("select * from u where email = $1", ["a@b.co"], cause);
    const text = describeError(error);
    expect(text).not.toContain("a@b.co");
    expect(text).toContain("select * from u where email = $1");
    expect(text).toContain("PostgresError: deadlock detected");
  });

  test("a wrapped cause is named, one level deep", () => {
    const error = new Error("Account deletion marker could not be written", { cause: new Error("403 Forbidden") });
    expect(describeError(error)).toBe(
      "Error: Account deletion marker could not be written (cause: Error: 403 Forbidden)",
    );
  });
});
