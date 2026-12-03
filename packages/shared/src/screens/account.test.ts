import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  ACCOUNT_DELETION_PENDING,
  DELETE_ACCOUNT_CONFIRMATION,
  DELETE_ACCOUNT_ITEMS,
  MISSING_ACCOUNT_MESSAGE,
  deleteConfirmationMatches,
} from "./account";

describe("deleteConfirmationMatches", () => {
  test("DELETE, trimmed and in any case", () => {
    expect(DELETE_ACCOUNT_CONFIRMATION).toBe("DELETE");
    expect(deleteConfirmationMatches("DELETE")).toBe(true);
    expect(deleteConfirmationMatches(" delete ")).toBe(true);
  });
  test("anything else", () => {
    expect(deleteConfirmationMatches("DELET")).toBe(false);
    expect(deleteConfirmationMatches("DELETE ME")).toBe(false);
    expect(deleteConfirmationMatches("")).toBe(false);
  });
});

describe("account copy", () => {
  test("literals", () => {
    expect(ACCOUNT_DELETION_PENDING).toBe("Account deletion in progress");
    expect(DELETE_ACCOUNT_ITEMS).toHaveLength(5);
    expect(DELETE_ACCOUNT_ITEMS[4]).toBe("Your sign-in (Apple, Google or email)");
  });
  test("MISSING_ACCOUNT_MESSAGE is the literal the server throws", () => {
    expect(MISSING_ACCOUNT_MESSAGE).toBe("User not found in database");
    const src = readFileSync(new URL("../../../../apps/web/src/server/trpc/trpc.ts", import.meta.url), "utf8");
    expect(src).toContain(`"${MISSING_ACCOUNT_MESSAGE}"`);
  });
});
