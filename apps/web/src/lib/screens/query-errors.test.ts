import { describe, expect, test } from "bun:test";
import { isNotFound, retryUnlessNotFound } from "./query-errors";

describe("isNotFound", () => {
  test("only a NOT_FOUND code", () => {
    expect(isNotFound({ data: { code: "NOT_FOUND" } })).toBe(true);
    expect(isNotFound({ data: { code: "INTERNAL_SERVER_ERROR" } })).toBe(false);
    expect(isNotFound({ data: null })).toBe(false);
    expect(isNotFound(null)).toBe(false);
    expect(isNotFound(undefined)).toBe(false);
  });
});

describe("retryUnlessNotFound", () => {
  test("retries other errors twice", () => {
    const e = { data: { code: "INTERNAL_SERVER_ERROR" } };
    expect(retryUnlessNotFound(0, e)).toBe(true);
    expect(retryUnlessNotFound(1, e)).toBe(true);
    expect(retryUnlessNotFound(2, e)).toBe(false);
  });
  test("never retries NOT_FOUND", () => {
    expect(retryUnlessNotFound(0, { data: { code: "NOT_FOUND" } })).toBe(false);
  });
});
