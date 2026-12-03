import { beforeEach, describe, expect, mock, test } from "bun:test";

type Row = { id: string; email: string | null; clerkId: string | null; secondaryClerkId: string | null };

let authUserId: string | null = "clerk_me";
let clerkEmails: { emailAddress: string; verification: { status: string } | null }[] = [];
// Each db.select() resolves to the next queued result.
let selectQueue: Row[][] = [];
const updates: Record<string, unknown>[] = [];

mock.module("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: authUserId }),
  currentUser: async () =>
    authUserId ? { id: authUserId, emailAddresses: clerkEmails } : null,
}));

function chain(result: () => unknown) {
  const c: Record<string, unknown> = {};
  for (const k of ["from", "where", "limit"]) c[k] = () => c;
  c.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
    Promise.resolve(result()).then(res, rej);
  return c;
}

mock.module("@lib/db", () => ({
  db: {
    select: () => chain(() => selectQueue.shift() ?? []),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        updates.push(values);
        return chain(() => []);
      },
    }),
  },
}));

const { POST } = await import("./route");

const post = (body: unknown) =>
  POST(new Request("http://x/api/link-accounts", { method: "POST", body: JSON.stringify(body) }));

const victim: Row = { id: "u_victim", email: "victim@example.com", clerkId: "clerk_victim", secondaryClerkId: null };
const mine: Row = { id: "u_me", email: "me@example.com", clerkId: "clerk_me", secondaryClerkId: null };

beforeEach(() => {
  authUserId = "clerk_me";
  clerkEmails = [{ emailAddress: "me@example.com", verification: { status: "verified" } }];
  selectQueue = [];
  updates.length = 0;
});

describe("POST /api/link-accounts", () => {
  test("signed out is 401", async () => {
    authUserId = null;
    expect((await post({ email: "me@example.com" })).status).toBe(401);
    expect(updates).toEqual([]);
  });

  test("another user's email is 403 and links nothing", async () => {
    selectQueue = [[victim]];
    const res = await post({ email: "victim@example.com" });
    expect(res.status).toBe(403);
    expect(updates).toEqual([]);
  });

  test("own but unverified email is 403", async () => {
    clerkEmails = [{ emailAddress: "victim@example.com", verification: { status: "unverified" } }];
    selectQueue = [[victim]];
    expect((await post({ email: "victim@example.com" })).status).toBe(403);
    expect(updates).toEqual([]);
  });

  test("email + arbitrary secondaryClerkId for someone else's email is 403", async () => {
    selectQueue = [[victim]];
    expect((await post({ email: "victim@example.com", secondaryClerkId: "clerk_x" })).status).toBe(403);
    expect(updates).toEqual([]);
  });

  test("own verified email links the caller's session id as secondary", async () => {
    const devRecord = { ...mine, clerkId: "clerk_prod" };
    selectQueue = [[devRecord], []];
    const res = await post({ email: "ME@example.com" });
    expect(res.status).toBe(200);
    expect(updates).toEqual([{ secondaryClerkId: "clerk_me" }]);
  });

  test("a client-supplied Clerk id is refused, even with a verified email", async () => {
    selectQueue = [[mine], []];
    expect((await post({ secondaryClerkId: "clerk_someone" })).status).toBe(403);
    expect((await post({ email: "me@example.com", secondaryClerkId: "clerk_someone" })).status).toBe(
      403,
    );
    expect(updates).toEqual([]);
  });

  test("passing the session's own id as secondaryClerkId is allowed", async () => {
    selectQueue = [[{ ...mine, clerkId: "clerk_prod" }], []];
    const res = await post({ email: "me@example.com", secondaryClerkId: "clerk_me" });
    expect(res.status).toBe(200);
    expect(updates).toEqual([{ secondaryClerkId: "clerk_me" }]);
  });

  test("the session id already linked to another user is 409", async () => {
    selectQueue = [[{ ...mine, clerkId: "clerk_prod" }], [{ ...victim }]];
    expect((await post({ email: "me@example.com" })).status).toBe(409);
    expect(updates).toEqual([]);
  });

  test("already linked is a no-op", async () => {
    selectQueue = [[{ ...mine, clerkId: "clerk_prod", secondaryClerkId: "clerk_me" }]];
    expect((await post({ email: "me@example.com" })).status).toBe(200);
    expect(updates).toEqual([]);
  });

  test("missing email is 400", async () => {
    expect((await post({})).status).toBe(400);
  });
});
