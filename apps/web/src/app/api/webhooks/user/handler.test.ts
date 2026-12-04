import { beforeEach, describe, expect, mock, test } from "bun:test";

// The webhook handler with the real provisionDecision and linkClerkIdentity over an in-memory user table and a
// fake Clerk (route.test.ts covers the handler's own branches with the decision mocked).

type Row = {
  id: string;
  email: string | null;
  clerkId: string | null;
  secondaryClerkId: string | null;
  name: string | null;
  image: string | null;
  deletionRequestedAt: string | null;
};

let rows: Row[] = [];
const writes: Array<Record<string, unknown>> = [];

function handle(name: string) {
  return {
    name,
    insert: () => ({
      values: async (values: Record<string, unknown>) => {
        writes.push({ kind: "insert", ...values });
      },
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          writes.push({ kind: "update", ...values });
        },
      }),
    }),
  };
}
const db = handle("root");
const clerkTx = handle("clerk-tx");
mock.module("@lib/db", () => ({ db }));

mock.module("../../../../data/user-lock", () => ({
  withClerkIdentityLock: async (_on: unknown, _ids: string[], fn: (tx: unknown) => Promise<unknown>) => fn(clerkTx),
  withUserWriteLock: async (on: unknown, _userId: string, fn: (tx: unknown) => Promise<unknown>) => fn(on),
}));

const holds = (r: Row, clerkId: string) => r.clerkId === clerkId || r.secondaryClerkId === clerkId;
mock.module("../../../../data/account.repository", () => ({
  findUserForDeletion: async (_tx: unknown, clerkId: string) => rows.find((r) => holds(r, clerkId)),
  findUserByEmail: async (_tx: unknown, email: string) => rows.find((r) => r.email === email),
  findUserById: async (_tx: unknown, id: string) => rows.find((r) => r.id === id),
  setClerkSlot: async (
    _tx: unknown,
    id: string,
    slot: "clerkId" | "secondaryClerkId",
    clerkId: string,
    values: Record<string, unknown>,
  ) => {
    const r = rows.find((x) => x.id === id)!;
    const next = { [slot]: clerkId, ...values };
    writes.push({ kind: "update", ...next });
    Object.assign(r, next);
    return r;
  },
}));

// Which Clerk ids Clerk no longer has.
let deletedInClerk = new Set<string>();
mock.module("@lib/clerk-admin", () => ({
  clerkAdmin: { exists: async (id: string) => !deletedInClerk.has(id) },
}));

const { createUserWebhookHandler } = await import("./handler");

type Event = { type: string; data: Record<string, unknown> };
let event: Event;
const handler = createUserWebhookHandler({
  headers: async () => new Headers(),
  createVerifier: () => ({ verify: () => event }),
  db: db as never,
});
const send = () => handler(new Request("http://x/api/webhooks/user", { method: "POST", body: "{}" }));

const userEvent = (type: string, id: string): Event => ({
  type,
  data: {
    id,
    first_name: "Old",
    last_name: "Account",
    image_url: "https://img/old.png",
    primary_email_address_id: "e1",
    email_addresses: [{ id: "e1", email_address: "ann@example.com", verification: { status: "verified" } }],
  },
});

// Account B, registered with the email of deleted account A.
const replacement = (over: Partial<Row> = {}): Row => ({
  id: "u_b",
  email: "ann@example.com",
  clerkId: "clerk_b",
  secondaryClerkId: null,
  name: "Ann B",
  image: null,
  deletionRequestedAt: null,
  ...over,
});

beforeEach(() => {
  rows = [];
  writes.length = 0;
  deletedInClerk = new Set();
});

describe("user webhook: a deleted Clerk identity never links by email", () => {
  for (const type of ["user.created", "user.updated"]) {
    test(`a delayed ${type} for deleted account A leaves replacement account B untouched`, async () => {
      deletedInClerk.add("clerk_a");
      rows = [replacement()];
      const before = structuredClone(rows);
      event = userEvent(type, "clerk_a");
      expect((await send()).status).toBe(200);
      expect(writes).toEqual([]);
      expect(rows).toEqual(before);
    });

    test(`${type} with B's primary slot empty: still no link for deleted A`, async () => {
      deletedInClerk.add("clerk_a");
      rows = [replacement({ clerkId: null })];
      const before = structuredClone(rows);
      event = userEvent(type, "clerk_a");
      expect((await send()).status).toBe(200);
      expect(writes).toEqual([]);
      expect(rows).toEqual(before);
    });
  }

  test("a live Clerk identity with the verified email still links (regression)", async () => {
    rows = [replacement()];
    event = userEvent("user.created", "clerk_a");
    expect((await send()).status).toBe(200);
    expect(rows[0]?.secondaryClerkId).toBe("clerk_a");
  });
});
