import { describe, expect, test } from "bun:test";
import { isDbBackedUser } from "./db-user";

describe("isDbBackedUser", () => {
  test("a merged DB user is DB-backed, even with a null clerkId column", () => {
    expect(isDbBackedUser({ id: "cuid1", clerkId: "user_abc" })).toBe(true);
    expect(isDbBackedUser({ id: "cuid1", clerkId: null })).toBe(true);
  });

  test("the Clerk-only fallback (no DB columns) is not", () => {
    expect(isDbBackedUser({ id: "user_abc", fullName: "x", emailAddresses: [] })).toBe(false);
  });

  test("missing user or empty id is not", () => {
    expect(isDbBackedUser(null)).toBe(false);
    expect(isDbBackedUser(undefined)).toBe(false);
    expect(isDbBackedUser({ id: "", clerkId: "user_abc" })).toBe(false);
  });
});
