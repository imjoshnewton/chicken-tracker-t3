import { describe, expect, test } from "bun:test";
import {
  ACCOUNT_DELETION_PENDING,
  APPLE_ID_MISMATCH,
  APPLE_REVOKE_FAILED,
  DELETE_ACCOUNT_FAILED,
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
  // The server imports this constant (its wiring is covered by the web guard tests); only the value is pinned here.
  test("MISSING_ACCOUNT_MESSAGE is the literal the server throws", () => {
    expect(MISSING_ACCOUNT_MESSAGE).toBe("User not found in database");
  });
  test("deletion errors are the literals the app shows", () => {
    expect(DELETE_ACCOUNT_FAILED).toBe("Couldn't finish deleting your account. Try again.");
    expect(APPLE_REVOKE_FAILED).toBe("Couldn't remove Sign in with Apple. Try again.");
    expect(APPLE_ID_MISMATCH).toBe("That Apple ID isn't the one on this account.");
  });
});
