import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";
import { ACCOUNT_DELETION_PENDING } from "@flocknerd/shared";

type Event = { type: string; data: Record<string, unknown> };
let event: Event | null = null;

mock.module("svix", () => ({
  Webhook: class {
    verify() {
      if (!event) throw new Error("bad signature");
      return event;
    }
  },
}));
mock.module("next/headers", () => ({ headers: async () => new Headers() }));
mock.module("@lib/clerk-webhook-secret", () => ({ getWebhookSecret: () => "whsec_test" }));

// Every write, with the handle it ran on.
const writes: Array<{ kind: "insert" | "update"; values: Record<string, unknown>; on: unknown }> = [];
function handle(name: string) {
  const h: Record<string, unknown> = { name };
  h.insert = () => ({
    values: async (values: Record<string, unknown>) => {
      writes.push({ kind: "insert", values, on: h });
    },
  });
  h.update = () => ({
    set: (values: Record<string, unknown>) => ({
      where: async () => {
        writes.push({ kind: "update", values, on: h });
      },
    }),
  });
  h.select = () => {
    throw new Error("the route reads only through provisionDecision");
  };
  return h;
}
const db = handle("root");
const clerkTx = handle("clerk-tx");
mock.module("@lib/db", () => ({ db }));

const clerkLocks: Array<{ on: unknown; ids: string[] }> = [];
let tombstoned = new Set<string>();
const userLocks: Array<{ on: unknown; userId: string; opts: unknown }> = [];
mock.module("../../../../data/user-lock", () => ({
  withClerkIdentityLock: async (on: unknown, ids: string[], fn: (tx: unknown) => Promise<unknown>) => {
    clerkLocks.push({ on, ids });
    return fn(clerkTx);
  },
  withUserWriteLock: async (
    on: unknown,
    userId: string,
    fn: (tx: unknown) => Promise<unknown>,
    opts?: { ifTombstoned?: string },
  ) => {
    userLocks.push({ on, userId, opts });
    if (tombstoned.has(userId)) {
      if (opts?.ifTombstoned === "skip") return { skipped: true };
      throw new TRPCError({ code: "FORBIDDEN", message: ACCOUNT_DELETION_PENDING });
    }
    return fn(on);
  },
}));

type Decision = { kind: string; row?: Record<string, unknown>; slot?: string };
let decision: Decision = { kind: "insert" };
const provisionDecision = mock(
  async (_tx: unknown, _clerkId: string, _email: string | null, _verified: boolean) => decision,
);
let linkFails = false;
const linkClerkIdentity = mock(
  async (tx: unknown, rowId: string, clerkId: string, fields: Record<string, unknown>) => {
    if (linkFails) throw new TRPCError({ code: "FORBIDDEN", message: ACCOUNT_DELETION_PENDING });
    writes.push({ kind: "update", values: { rowId, clerkId, ...fields }, on: tx });
    return { id: rowId };
  },
);
mock.module("../../../../services/account-guard", () => ({ provisionDecision, linkClerkIdentity }));

const { POST } = await import("./route");

const send = () => POST(new Request("http://x/api/webhooks/user", { method: "POST", body: JSON.stringify({}) }));

const userEvent = (type: string, status = "verified", id = "clerk_new"): Event => ({
  type,
  data: {
    id,
    first_name: "Ann",
    last_name: "Lee",
    image_url: "https://img/a.png",
    primary_email_address_id: "e1",
    email_addresses: [{ id: "e1", email_address: "ann@example.com", verification: { status } }],
  },
});

const liveRow = { id: "u_live", email: "ann@example.com", clerkId: "clerk_new", secondaryClerkId: null };

beforeEach(() => {
  event = null;
  writes.length = 0;
  clerkLocks.length = 0;
  userLocks.length = 0;
  tombstoned = new Set();
  decision = { kind: "insert" };
  linkFails = false;
  provisionDecision.mockClear();
  linkClerkIdentity.mockClear();
});

describe("POST /api/webhooks/user", () => {
  test("a bad signature is 400 and writes nothing", async () => {
    expect((await send()).status).toBe(400);
    expect(writes).toEqual([]);
  });

  test("the decision runs inside the Clerk identity lock with the event's verified-ness", async () => {
    event = userEvent("user.created", "unverified");
    await send();
    expect(clerkLocks).toEqual([{ on: db, ids: ["clerk_new"] }]);
    expect(provisionDecision.mock.calls[0]).toEqual([clerkTx, "clerk_new", "ann@example.com", false]);
  });

  test("a delayed user.created decided refuse is 200 and inserts nothing", async () => {
    event = userEvent("user.created");
    decision = { kind: "refuse" };
    expect((await send()).status).toBe(200);
    expect(writes).toEqual([]);
  });

  test("insert: the insert runs on the Clerk lock's transaction", async () => {
    event = userEvent("user.created");
    decision = { kind: "insert" };
    expect((await send()).status).toBe(200);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({
      kind: "insert",
      on: clerkTx,
      values: { clerkId: "clerk_new", email: "ann@example.com", name: "Ann Lee", image: "https://img/a.png" },
    });
  });

  test("regression: a new Clerk id whose verified email matches a live row links it, with no insert", async () => {
    event = userEvent("user.created");
    decision = { kind: "link", row: { ...liveRow, clerkId: "clerk_old" }, slot: "secondaryClerkId" };
    expect((await send()).status).toBe(200);
    expect(linkClerkIdentity.mock.calls[0]).toEqual([
      clerkTx,
      "u_live",
      "clerk_new",
      { email: "ann@example.com", image: "https://img/a.png", name: "Ann Lee" },
    ]);
    expect(writes.map((w) => w.kind)).toEqual(["update"]);
  });

  test("a link refused because the row was tombstoned meanwhile is 200 and writes nothing", async () => {
    event = userEvent("user.created");
    decision = { kind: "link", row: liveRow, slot: "clerkId" };
    linkFails = true;
    expect((await send()).status).toBe(200);
    expect(writes).toEqual([]);
  });

  test("user.updated for a live row updates it under its user lock, on the Clerk lock's transaction", async () => {
    event = userEvent("user.updated");
    decision = { kind: "existing", row: liveRow };
    expect((await send()).status).toBe(200);
    expect(userLocks).toEqual([{ on: clerkTx, userId: "u_live", opts: { ifTombstoned: "skip" } }]);
    expect(writes).toEqual([
      { kind: "update", values: { name: "Ann Lee", email: "ann@example.com", image: "https://img/a.png" }, on: clerkTx },
    ]);
  });

  test("user.updated for a tombstoned row: the lock skips, 200 and no update", async () => {
    event = userEvent("user.updated");
    decision = { kind: "existing", row: liveRow };
    tombstoned.add("u_live");
    expect((await send()).status).toBe(200);
    expect(writes).toEqual([]);
  });

  test("existing for a row that doesn't hold this Clerk id (both slots taken by others) is not updated", async () => {
    event = userEvent("user.updated");
    decision = { kind: "existing", row: { ...liveRow, clerkId: "c_a", secondaryClerkId: "c_b" } };
    expect((await send()).status).toBe(200);
    expect(writes).toEqual([]);
  });

  test("other event types write nothing and take no lock", async () => {
    event = { type: "session.created", data: { id: "x" } };
    expect((await send()).status).toBe(200);
    expect(clerkLocks).toEqual([]);
    expect(writes).toEqual([]);
  });
});
