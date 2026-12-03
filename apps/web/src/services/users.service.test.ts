import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";
import type { user } from "@lib/db/schema-postgres";

let owns = true;
const assertFlockOwner = mock(async (_flockId: string, _userId: string, _dbOrTx?: unknown) => {
  if (!owns) throw new TRPCError({ code: "NOT_FOUND" });
});
const updateUserRepo = mock(async (_db: unknown, userId: string, data: Record<string, unknown>) => [{ id: userId, ...data }]);
const setDefaultFlockRepo = mock(async (_db: unknown, _userId: string, _flockId: string) => []);

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({
  withTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}),
}));
// The user lock as a recorder: it runs the callback on `fakeTx`, or refuses with `lockError`.
const fakeTx = { tx: "fake" };
let lockError: unknown = null;
const withUserWriteLock = mock(async (_db: unknown, _userId: string, fn: (tx: unknown) => Promise<unknown>) => {
  if (lockError) throw lockError;
  return fn(fakeTx);
});
mock.module("../data/user-lock", () => ({ withUserWriteLock }));
const forbidden = () => new TRPCError({ code: "FORBIDDEN", message: "ACCOUNT_DELETION_PENDING" });
mock.module("./flocks.service", () => ({ assertFlockOwner }));
mock.module("../data/users.repository", () => ({
  getUserByClerkId: mock(async () => undefined),
  updateUser: updateUserRepo,
  setDefaultFlock: setDefaultFlockRepo,
}));

const { setDefaultFlock, sessionUserFor, updateUser } = await import("./users.service");

async function notFound(run: () => unknown) {
  const error = await Promise.resolve()
    .then(run)
    .then(
      () => null,
      (e: unknown) => e,
    );
  expect(error).toBeInstanceOf(TRPCError);
  expect((error as TRPCError).code).toBe("NOT_FOUND");
}

describe("setDefaultFlock", () => {
  beforeEach(() => {
    owns = true;
    lockError = null;
    assertFlockOwner.mockClear();
    setDefaultFlockRepo.mockClear();
    withUserWriteLock.mockClear();
  });

  test("another user's flock is NOT_FOUND and nothing is written", async () => {
    owns = false;
    await notFound(() => setDefaultFlock("u1", "f9"));
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f9", "u1", fakeTx]);
    expect(setDefaultFlockRepo).not.toHaveBeenCalled();
  });

  test("the owner's flock is written", async () => {
    await setDefaultFlock("u1", "f1");
    expect(setDefaultFlockRepo).toHaveBeenCalledTimes(1);
    expect(setDefaultFlockRepo.mock.calls[0]).toEqual([fakeTx, "u1", "f1"]);
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
  });

  test("a refused lock is FORBIDDEN and nothing is written", async () => {
    lockError = forbidden();
    await expect(setDefaultFlock("u1", "f1")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(setDefaultFlockRepo).not.toHaveBeenCalled();
  });
});

describe("updateUser", () => {
  beforeEach(() => {
    lockError = null;
    updateUserRepo.mockClear();
    withUserWriteLock.mockClear();
  });

  test("updates under the user's own lock, on its transaction", async () => {
    const row = await updateUser("u1", { name: "N", image: "" });
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(updateUserRepo.mock.calls[0]).toEqual([fakeTx, "u1", { name: "N", image: "" }]);
    expect(row).toMatchObject({ id: "u1", name: "N" });
  });

  test("a refused lock is FORBIDDEN and nothing is written", async () => {
    lockError = forbidden();
    await expect(updateUser("u1", { name: "N", image: "" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(updateUserRepo).not.toHaveBeenCalled();
  });
});

describe("sessionUserFor", () => {
  const u = { id: "u1", clerkId: "user_a", secondaryClerkId: "user_b" } as typeof user.$inferSelect;

  test("an empty clerk id, or either of the session user's ids, returns the session user", () => {
    expect(sessionUserFor("", u)).toBe(u);
    expect(sessionUserFor("user_a", u)).toBe(u);
    expect(sessionUserFor("user_b", u)).toBe(u);
  });

  test("someone else's clerk id is NOT_FOUND", async () => {
    await notFound(() => sessionUserFor("user_other", u));
  });

  test("a null id on the session user never matches a clerk id", async () => {
    const bare = { ...u, clerkId: null, secondaryClerkId: null };
    await notFound(() => sessionUserFor("user_a", bare));
  });

  test("keeps the full user type", () => {
    const r = sessionUserFor("", u);
    const fields: Pick<
      typeof user.$inferSelect,
      | "id"
      | "name"
      | "email"
      | "image"
      | "defaultFlock"
      | "onboardingStartedAt"
      | "onboardingCompletedAt"
      | "onboardingCurrentStep"
    > = r;
    expect(fields.id).toBe("u1");
  });
});
