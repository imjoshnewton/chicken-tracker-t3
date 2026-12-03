import { beforeEach, describe, expect, mock, test } from "bun:test";

type Row = Record<string, unknown>;

let clerkUser: Record<string, unknown> | null = null;
let selectQueue: Row[][] = [];
const updates: Row[] = [];
const inserts: Row[] = [];
let insertResult: Row[] = [];

mock.module("@clerk/nextjs/server", () => ({ currentUser: async () => clerkUser }));
mock.module("next/navigation", () => ({
  redirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
}));

function chain(result: () => unknown) {
  const c: Record<string, unknown> = {};
  for (const k of ["from", "where", "limit", "returning", "onConflictDoNothing"]) c[k] = () => c;
  c.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
    Promise.resolve(result()).then(res, rej);
  return c;
}

const db = {
  select: () => chain(() => selectQueue.shift() ?? []),
  update: () => ({
    set: (values: Row) => {
      updates.push(values);
      return chain(() => [{ id: "u_existing", ...values }]);
    },
  }),
  insert: () => ({
    values: (values: Row) => {
      inserts.push(values);
      return chain(() => insertResult);
    },
  }),
};
mock.module("./db", () => ({ db }));
mock.module("@lib/db", () => ({ db }));

const { currentUsr } = await import("./auth");

const withEmail = (status: string) => ({
  id: "clerk_new",
  fullName: "New",
  imageUrl: "",
  primaryEmailAddressId: "e1",
  primaryEmailAddress: { emailAddress: "owner@example.com" },
  emailAddresses: [{ id: "e1", emailAddress: "owner@example.com", verification: { status } }],
});

const existing = { id: "u_existing", email: "owner@example.com", clerkId: "clerk_owner", secondaryClerkId: null };

beforeEach(() => {
  clerkUser = null;
  selectQueue = [];
  updates.length = 0;
  inserts.length = 0;
  insertResult = [];
});

describe("currentUsr email linking", () => {
  test("an unverified primary email never links to the existing user", async () => {
    clerkUser = withEmail("unverified");
    // 1) by clerk id: none; (no email lookup); 2) retry select after insert conflict: none
    selectQueue = [[], []];
    await currentUsr();
    expect(updates).toEqual([]);
  });

  test("a verified primary email links as secondary (existing flow)", async () => {
    clerkUser = withEmail("verified");
    selectQueue = [[], [existing]];
    const user = await currentUsr();
    expect(updates[0]).toMatchObject({ secondaryClerkId: "clerk_new" });
    expect(user.id).toBe("u_existing");
  });
});
