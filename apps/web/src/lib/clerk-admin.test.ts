import { describe, expect, mock, test } from "bun:test";

const { createClerkAdmin, ClerkTimeoutError, CLERK_TIMEOUT_MS } = await import("./clerk-admin");

/** Shaped like Clerk's ClerkAPIResponseError: the SDK's type guard matches on the constructor's `kind`. */
class FakeClerkApiError extends Error {
  static kind = "ClerkAPIResponseError";
  constructor(readonly status: number) {
    super(`clerk ${status}`);
  }
}

function adminWith(
  users: { deleteUser?: (id: string) => Promise<unknown>; getUser?: (id: string) => Promise<unknown> },
  opts?: { timeoutMs?: number },
) {
  const client = {
    users: {
      deleteUser: users.deleteUser ?? (async () => ({})),
      getUser: users.getUser ?? (async () => ({ externalAccounts: [] })),
    },
  };
  return createClerkAdmin(async () => client as never, opts);
}

/** A Clerk request that never answers. */
const hang = () => new Promise<never>(() => {});

describe("clerkAdmin timeouts (calls made while a lock is held)", () => {
  test("the default is 10 s, like the Apple requests", () => {
    expect(CLERK_TIMEOUT_MS).toBe(10_000);
  });

  test("a hung deleteUser rejects with ClerkTimeoutError (retryable), not missing", async () => {
    const admin = adminWith({ deleteUser: hang }, { timeoutMs: 20 });
    await expect(admin.deleteUser("c1")).rejects.toBeInstanceOf(ClerkTimeoutError);
  });

  test("a hung getUser rejects exists and appleSubjects with ClerkTimeoutError", async () => {
    const admin = adminWith({ getUser: hang }, { timeoutMs: 20 });
    await expect(admin.exists("c1")).rejects.toBeInstanceOf(ClerkTimeoutError);
    await expect(admin.appleSubjects("c1")).rejects.toBeInstanceOf(ClerkTimeoutError);
  });

  test("a hung client lookup times out too", async () => {
    const admin = createClerkAdmin(hang as never, { timeoutMs: 20 });
    await expect(admin.deleteUser("c1")).rejects.toBeInstanceOf(ClerkTimeoutError);
  });
});

describe("clerkAdmin.deleteUser", () => {
  test("a deleted user is deleted", async () => {
    const deleteUser = mock(async () => ({}));
    expect(await adminWith({ deleteUser }).deleteUser("c1")).toBe("deleted");
    expect(deleteUser).toHaveBeenCalledWith("c1");
  });

  test("a 404 is missing", async () => {
    const deleteUser = async () => {
      throw new FakeClerkApiError(404);
    };
    expect(await adminWith({ deleteUser }).deleteUser("c1")).toBe("missing");
  });

  test("any other failure rejects", async () => {
    const deleteUser = async () => {
      throw new FakeClerkApiError(500);
    };
    await expect(adminWith({ deleteUser }).deleteUser("c1")).rejects.toThrow("clerk 500");
  });
});

describe("clerkAdmin.exists", () => {
  test("true when Clerk has the user, false on 404, rejects otherwise", async () => {
    expect(await adminWith({}).exists("c1")).toBe(true);
    expect(
      await adminWith({
        getUser: async () => {
          throw new FakeClerkApiError(404);
        },
      }).exists("c1"),
    ).toBe(false);
    await expect(
      adminWith({
        getUser: async () => {
          throw new FakeClerkApiError(503);
        },
      }).exists("c1"),
    ).rejects.toThrow("clerk 503");
  });
});

describe("clerkAdmin.appleSubjects", () => {
  test("the Apple account's subject", async () => {
    const getUser = async () => ({
      externalAccounts: [
        { provider: "oauth_google", externalId: "google-G" },
        { provider: "oauth_apple", externalId: "apple-A" },
      ],
    });
    expect(await adminWith({ getUser }).appleSubjects("c1")).toEqual(["apple-A"]);
  });

  test("none for a Google-only user or a missing one", async () => {
    const google = async () => ({ externalAccounts: [{ provider: "oauth_google", externalId: "google-G" }] });
    expect(await adminWith({ getUser: google }).appleSubjects("c1")).toEqual([]);
    const missing = async () => {
      throw new FakeClerkApiError(404);
    };
    expect(await adminWith({ getUser: missing }).appleSubjects("c1")).toEqual([]);
  });
});
