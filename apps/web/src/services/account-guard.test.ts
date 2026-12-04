import { beforeEach, describe, expect, mock, test } from "bun:test";

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({ runTransaction: async () => {
  throw new Error("no transaction in this test");
} }));

const { provisionDecision, linkClerkIdentity, isTombstoned } = await import("./account-guard");

type Row = {
  id: string;
  clerkId: string | null;
  secondaryClerkId: string | null;
  email: string | null;
  name: string | null;
  image: string | null;
  deletionRequestedAt: string | null;
};

const row = (over: Partial<Row> = {}): Row => ({
  id: "u1",
  clerkId: "c-old",
  secondaryClerkId: null,
  email: "a@b.co",
  name: "Ann",
  image: null,
  deletionRequestedAt: null,
  ...over,
});
const TOMB = "2026-12-03 10:00:00.000";
const tx = { name: "tx" } as never;

function deps(byId: Row | undefined, byEmail: Row | undefined, exists = true) {
  return {
    findUserForDeletion: mock(async (_tx: unknown, _id: string) => byId),
    findUserByEmail: mock(async (_tx: unknown, _email: string) => byEmail),
    clerkUserExists: mock(async (_id: string) => exists),
  };
}

describe("isTombstoned", () => {
  test("only a row with a deletion time", () => {
    expect(isTombstoned({ deletionRequestedAt: TOMB })).toBe(true);
    expect(isTombstoned({ deletionRequestedAt: null })).toBe(false);
    expect(isTombstoned({})).toBe(false);
    expect(isTombstoned(null)).toBe(false);
    expect(isTombstoned(undefined)).toBe(false);
  });
});

describe("provisionDecision", () => {
  test("a live row for the Clerk id is existing", async () => {
    const r = row({ clerkId: "c1" });
    const d = deps(r, undefined);
    expect(await provisionDecision(tx, "c1", "a@b.co", true, d)).toEqual({ kind: "existing", row: r });
    expect(d.findUserForDeletion.mock.calls[0]).toEqual([tx, "c1"]);
    expect(d.findUserByEmail).not.toHaveBeenCalled();
  });

  test("a tombstoned row for the Clerk id is refused", async () => {
    const d = deps(row({ clerkId: "c1", deletionRequestedAt: TOMB }), undefined);
    expect(await provisionDecision(tx, "c1", "a@b.co", true, d)).toEqual({ kind: "refuse" });
  });

  test("a live row with the verified email and no clerkId links the clerkId slot", async () => {
    const r = row({ clerkId: null });
    const d = deps(undefined, r);
    expect(await provisionDecision(tx, "c1", "a@b.co", true, d)).toEqual({ kind: "link", row: r, slot: "clerkId" });
    expect(d.findUserByEmail.mock.calls[0]).toEqual([tx, "a@b.co"]);
  });

  test("clerkId taken and secondaryClerkId free links the secondary slot", async () => {
    const r = row();
    expect(await provisionDecision(tx, "c1", "a@b.co", true, deps(undefined, r))).toEqual({
      kind: "link",
      row: r,
      slot: "secondaryClerkId",
    });
  });

  test("both slots taken is existing with that row (today's behaviour, no write)", async () => {
    const r = row({ secondaryClerkId: "c-other" });
    expect(await provisionDecision(tx, "c1", "a@b.co", true, deps(undefined, r))).toEqual({ kind: "existing", row: r });
  });

  test("an unverified email matching a live row is refused", async () => {
    expect(await provisionDecision(tx, "c1", "a@b.co", false, deps(undefined, row({ clerkId: null })))).toEqual({
      kind: "refuse",
    });
  });

  test("a tombstoned row with that email is refused", async () => {
    const d = deps(undefined, row({ clerkId: null, deletionRequestedAt: TOMB }));
    expect(await provisionDecision(tx, "c1", "a@b.co", true, d)).toEqual({ kind: "refuse" });
  });

  test("a Clerk user that no longer exists is refused", async () => {
    const d = deps(undefined, undefined, false);
    expect(await provisionDecision(tx, "c1", "a@b.co", true, d)).toEqual({ kind: "refuse" });
    expect(d.clerkUserExists).toHaveBeenCalledWith("c1");
  });

  test("an email match for a Clerk user that no longer exists is refused, never linked", async () => {
    const r = row({ clerkId: null });
    const d = deps(undefined, r, false);
    expect(await provisionDecision(tx, "c-deleted", "a@b.co", true, d)).toEqual({ kind: "refuse" });
    expect(d.clerkUserExists).toHaveBeenCalledWith("c-deleted");
    // The secondary slot too: a deleted account's late webhook must not attach to the replacement account.
    const d2 = deps(undefined, row(), false);
    expect(await provisionDecision(tx, "c-deleted", "a@b.co", true, d2)).toEqual({ kind: "refuse" });
  });

  test("an email match with both slots taken is refused when the Clerk user no longer exists", async () => {
    const d = deps(undefined, row({ secondaryClerkId: "c-other" }), false);
    expect(await provisionDecision(tx, "c-deleted", "a@b.co", true, d)).toEqual({ kind: "refuse" });
  });

  test("a link checks that the Clerk user exists before deciding", async () => {
    const d = deps(undefined, row({ clerkId: null }));
    await provisionDecision(tx, "c1", "a@b.co", true, d);
    expect(d.clerkUserExists).toHaveBeenCalledTimes(1);
    expect(d.clerkUserExists).toHaveBeenCalledWith("c1");
  });

  test("a Clerk existence check that fails (timeout) rejects: no decision, nothing linked", async () => {
    const d = deps(undefined, row({ clerkId: null }));
    d.clerkUserExists.mockImplementationOnce(async () => {
      throw new Error("Clerk getUser timed out");
    });
    await expect(provisionDecision(tx, "c1", "a@b.co", true, d)).rejects.toThrow("timed out");
  });

  test("otherwise insert; no email skips the email lookup", async () => {
    expect(await provisionDecision(tx, "c1", "a@b.co", true, deps(undefined, undefined))).toEqual({ kind: "insert" });
    const d = deps(undefined, undefined);
    expect(await provisionDecision(tx, "c1", null, false, d)).toEqual({ kind: "insert" });
    expect(d.findUserByEmail).not.toHaveBeenCalled();
  });
});

describe("linkClerkIdentity", () => {
  const fields = { email: "a@b.co", image: "https://img", name: "Ann B" };
  let reread: Row | undefined;
  let lockedTx: unknown;
  const withUserWriteLock = mock(async (given: unknown, userId: string, fn: (tx: unknown) => Promise<unknown>) => {
    expect(given).toBe(tx);
    expect(userId).toBe("u1");
    lockedTx = { name: "locked" };
    return fn(lockedTx);
  });
  const findUserById = mock(async (_tx: unknown, _id: string) => reread);
  const setClerkSlot = mock(
    async (_tx: unknown, _id: string, slot: "clerkId" | "secondaryClerkId", clerkId: string, values: Record<string, unknown>) =>
      ({ ...reread!, [slot]: clerkId, ...values }) as Row,
  );
  const linkDeps = { withUserWriteLock, findUserById, setClerkSlot } as never;

  beforeEach(() => {
    withUserWriteLock.mockClear();
    findUserById.mockClear();
    setClerkSlot.mockClear();
  });

  test("a slot filled between the decision and the lock: no write, the row is returned", async () => {
    reread = row({ secondaryClerkId: "c-other" });
    expect(await linkClerkIdentity<Row>(tx, "u1", "c1", fields, linkDeps)).toEqual(reread);
    expect(findUserById.mock.calls[0]).toEqual([lockedTx, "u1"]);
    expect(setClerkSlot).not.toHaveBeenCalled();
  });

  test("the Clerk id already on the row: no write", async () => {
    reread = row({ secondaryClerkId: "c1" });
    expect(await linkClerkIdentity<Row>(tx, "u1", "c1", fields, linkDeps)).toEqual(reread);
    expect(setClerkSlot).not.toHaveBeenCalled();
  });

  test("the first free slot gets the Clerk id and today's profile fields, under the lock", async () => {
    reread = row({ clerkId: null });
    const linked = await linkClerkIdentity<Row>(tx, "u1", "c1", fields, linkDeps);
    expect(setClerkSlot.mock.calls[0]).toEqual([lockedTx, "u1", "clerkId", "c1", fields]);
    expect(linked.clerkId).toBe("c1");

    reread = row();
    await linkClerkIdentity<Row>(tx, "u1", "c1", fields, linkDeps);
    expect(setClerkSlot.mock.calls[1]?.[2]).toBe("secondaryClerkId");
  });

  test("a missing name keeps the row's name", async () => {
    reread = row({ clerkId: null });
    await linkClerkIdentity<Row>(tx, "u1", "c1", { ...fields, name: null }, linkDeps);
    expect(setClerkSlot.mock.calls[0]?.[4]).toEqual({ ...fields, name: "Ann" });
  });
});
