import { describe, expect, mock, test } from "bun:test";
import { ACCOUNT_DELETION_PENDING } from "@flocknerd/shared";

let sessionUser: Record<string, unknown> | null = null;
mock.module("@lib/auth", () => ({ currentUsr: async () => sessionUser }));

const { requireUserId } = await import("./require-user");

describe("requireUserId", () => {
  test("returns the DB user's id", async () => {
    sessionUser = { id: "cuid1", clerkId: "user_abc", fullName: "A" };
    expect(await requireUserId()).toBe("cuid1");
  });

  test("a Clerk-only fallback user (Clerk id, no DB row) is Unauthorized", async () => {
    sessionUser = { id: "user_abc", fullName: "A", emailAddresses: [] };
    await expect(requireUserId()).rejects.toThrow("Unauthorized");
  });

  test("a tombstoned user is refused with the deletion-pending message", async () => {
    sessionUser = { id: "cuid1", clerkId: "user_abc", deletionRequestedAt: "2026-12-03 10:00:00.000" };
    await expect(requireUserId()).rejects.toThrow(ACCOUNT_DELETION_PENDING);
  });

  test("no user is Unauthorized", async () => {
    sessionUser = null;
    await expect(requireUserId()).rejects.toThrow("Unauthorized");
  });
});
