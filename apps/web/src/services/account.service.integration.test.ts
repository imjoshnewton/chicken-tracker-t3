/**
 * Account deletion against a real database, with fake Clerk, Apple and bucket adapters. Runs ONLY on a
 * disposable Neon branch: the whole file is skipped unless `E2E_NEON_BRANCH_ID` is set, and before anything is
 * imported or written, `beforeAll` requires the e2e harness's `assertBranchTarget()` plus a local endpoint
 * check. Run it only through the harness:
 *   E2E_HARNESS="$TMPDIR/fn-e2e" bash "$TMPDIR/fn-e2e/with-branch.sh" \
 *     bun test src/services/account.service.integration.test.ts
 * It seeds its own users, flocks and rows tagged with a run id and removes whatever is left afterwards.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

type AccountModule = typeof import("./account.service");
type Lock = typeof import("../data/user-lock");
type Repo = typeof import("../data/account.repository");
type Auth = typeof import("@lib/auth");
type WebhookHandler = typeof import("../app/api/webhooks/user/handler");
type LogsService = typeof import("./logs.service");
type FlocksService = typeof import("./flocks.service");
type DbModule = typeof import("@lib/db");
type Schema = typeof import("@lib/db/schema-postgres");
type Orm = typeof import("drizzle-orm");
type Tx = Parameters<Parameters<Lock["withUserLock"]>[2]>[0];

const runId = `t5-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

let account: AccountModule;
let lock: Lock;
let repo: Repo;
let auth: Auth;
let webhookHandler: WebhookHandler;
let logsService: LogsService;
let flocksService: FlocksService;
let db: DbModule["db"];
let schema: Schema;
let orm: Orm;
let ready = false;
const seededUsers: string[] = [];
const seededClerkIds: string[] = [];

/** Endpoint id of a Neon host (`ep-xxx-123456` or `ep-xxx-123456-pooler`). */
function endpointOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname;
    return host.split(".")[0]!.replace(/-pooler$/, "");
  } catch {
    return null;
  }
}

async function guardBranchTarget(): Promise<void> {
  const harness = Bun.env.E2E_HARNESS;
  const endpointId = Bun.env.E2E_NEON_ENDPOINT_ID;
  if (!harness) throw new Error("E2E_HARNESS is not set: refusing to touch any database");
  if (!endpointId) throw new Error("E2E_NEON_ENDPOINT_ID is not set: refusing to touch any database");

  for (const name of ["DATABASE_URL", "DB_URL", "POSTGRES_URL"] as const) {
    const value = Bun.env[name];
    if (value === undefined) continue;
    if (endpointOf(value) !== endpointId) {
      throw new Error(`${name} does not point at the E2E branch endpoint: aborting`);
    }
  }
  if (!Bun.env.DATABASE_URL && !Bun.env.POSTGRES_URL) {
    throw new Error("No database URL set: aborting");
  }

  const { assertBranchTarget } = (await import(`${harness}/branch-target.ts`)) as {
    assertBranchTarget: () => Promise<void> | void;
  };
  await assertBranchTarget();
}

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// --- Fakes ---

/** A fake Clerk: the users it has, ids whose delete fails once, and a gate a delete can wait on. */
function fakeClerk() {
  const users = new Set<string>();
  const failOnce = new Set<string>();
  let gate: Promise<void> | null = null;
  return {
    users,
    failOnce,
    setGate(p: Promise<void> | null) {
      gate = p;
    },
    async deleteUser(id: string): Promise<"deleted" | "missing"> {
      if (gate) await gate;
      if (failOnce.delete(id)) throw new Error(`clerk ${id} down`);
      if (!users.delete(id)) return "missing";
      return "deleted";
    },
    async appleSubjects() {
      return [] as string[];
    },
    async exists(id: string) {
      return users.has(id);
    },
  };
}

function fakeStore() {
  const objects = new Map<string, unknown>();
  const swept: string[] = [];
  return {
    objects,
    swept,
    store: {
      bucket: "b",
      stat: async () => null,
      setDownloadToken: async (_path: string, token: string) => token,
      writeJson: async (path: string, value: unknown) => {
        objects.set(path, structuredClone(value));
      },
      listJson: async (prefix: string) =>
        [...objects.entries()]
          .filter(([path]) => path.startsWith(prefix))
          .map(([path, value]) => ({ path, value: structuredClone(value), updated: new Date().toISOString() })),
      deletePrefix: async (prefix: string) => {
        swept.push(prefix);
      },
      deleteObject: async (path: string) => {
        objects.delete(path);
      },
    },
  };
}

function serviceWith(clerk: ReturnType<typeof fakeClerk>, opts: { failFinalAt?: number } = {}) {
  const bucket = fakeStore();
  const logged: string[] = [];
  const service = account.createAccountService({
    clerkAdmin: clerk,
    appleRevoker: { revokeCode: async () => "revoked" as const },
    photoStore: async () => bucket.store,
    now: () => new Date(),
    log: (event) => logged.push(event),
    onFinalStatement: (index) => {
      if (opts.failFinalAt === index) throw new Error(`final statement ${index} failed`);
    },
  });
  return { service, bucket, logged };
}

// --- Seeding ---

type Seeded = { userId: string; clerkIds: string[]; flockIds: string[] };

async function seedUser(tag: string, clerkIds: string[]): Promise<Seeded> {
  const userId = `e2e-user-${runId}-${tag}`;
  await db.insert(schema.user).values({
    id: userId,
    name: `e2e ${runId}`,
    email: `${runId}-${tag}@e2e.flocknerd.test`,
    clerkId: clerkIds[0] ?? null,
    secondaryClerkId: clerkIds[1] ?? null,
  });
  seededUsers.push(userId);
  seededClerkIds.push(...clerkIds);

  const flockIds: string[] = [];
  for (const kind of ["live", "soft", "cascaded"] as const) {
    const flockId = `e2e-flock-${runId}-${tag}-${kind}`;
    flockIds.push(flockId);
    await db.insert(schema.flock).values({
      id: flockId,
      name: `e2e ${kind}`,
      imageUrl: "",
      type: "chicken",
      userId,
      deleted: kind === "soft",
    });
    const breedId = `e2e-breed-${runId}-${tag}-${kind}`;
    await db.insert(schema.breed).values({ id: breedId, count: 3, averageProduction: 0.7, flockId, breed: "Orpington" });
    await db.insert(schema.eggLog).values({ id: `e2e-log-${runId}-${tag}-${kind}`, count: 4, date: "2026-12-01", flockId, breedId });
    await db.insert(schema.expense).values({ id: `e2e-exp-${runId}-${tag}-${kind}`, amount: 12.5, date: "2026-12-01", flockId });
    await db.insert(schema.task).values({
      id: `e2e-task-${runId}-${tag}-${kind}`,
      title: "Clean coop",
      description: runId,
      dueDate: "2026-12-05 00:00:00.000",
      recurrence: "weekly",
      userId,
      flockId,
    });
  }
  await db.insert(schema.session).values({
    id: `e2e-s-${runId}-${tag}`,
    sessionToken: `e2e-s-${runId}-${tag}`,
    userId,
    expires: "2027-01-01 00:00:00.000",
  });
  await db.insert(schema.account).values({
    id: `e2e-acc-${runId}-${tag}`,
    userId,
    type: "oauth",
    provider: "e2e",
    providerAccountId: `e2e-acc-${runId}-${tag}`,
  });
  await db.insert(schema.notification).values({
    id: `e2e-n-${runId}-${tag}`,
    title: runId,
    message: tag,
    link: "/",
    userId,
  });
  // One flock deleted earlier through the flock cascade.
  await flocksService.deleteFlock(flockIds[2]!, userId);
  return { userId, clerkIds, flockIds };
}

/** How many rows of each kind the seeded user still has. */
async function remaining(s: Seeded) {
  const { eq, inArray } = orm;
  const count = async (rows: Promise<unknown[]>) => (await rows).length;
  return {
    user: await count(db.select().from(schema.user).where(eq(schema.user.id, s.userId))),
    flocks: await count(db.select().from(schema.flock).where(eq(schema.flock.userId, s.userId))),
    breeds: await count(db.select().from(schema.breed).where(inArray(schema.breed.flockId, s.flockIds))),
    logs: await count(db.select().from(schema.eggLog).where(inArray(schema.eggLog.flockId, s.flockIds))),
    expenses: await count(db.select().from(schema.expense).where(inArray(schema.expense.flockId, s.flockIds))),
    tasks: await count(db.select().from(schema.task).where(eq(schema.task.userId, s.userId))),
    notifications: await count(db.select().from(schema.notification).where(eq(schema.notification.userId, s.userId))),
    sessions: await count(db.select().from(schema.session).where(eq(schema.session.userId, s.userId))),
    accounts: await count(db.select().from(schema.account).where(eq(schema.account.userId, s.userId))),
  };
}

const NONE = { user: 0, flocks: 0, breeds: 0, logs: 0, expenses: 0, tasks: 0, notifications: 0, sessions: 0, accounts: 0 };
// Two live flocks (one soft-deleted) survive the earlier cascade, each with one of every row.
const SEEDED = { user: 1, flocks: 2, breeds: 2, logs: 2, expenses: 2, tasks: 2, notifications: 1, sessions: 1, accounts: 1 };

async function rowsHolding(clerkId: string) {
  const { eq, or } = orm;
  return db
    .select()
    .from(schema.user)
    .where(or(eq(schema.user.clerkId, clerkId), eq(schema.user.secondaryClerkId, clerkId)));
}

type Kind = "existing" | "link" | "insert" | "refuse";

const provisionDepsFor = (clerk: ReturnType<typeof fakeClerk>) => ({
  findUserForDeletion: repo.findUserForDeletion,
  findUserByEmail: repo.findUserByEmail,
  clerkUserExists: (id: string) => clerk.exists(id),
});

/**
 * The real `currentUsr` (through `currentUsrWith`) for a Clerk user with a verified email, on the real database.
 * `afterDecision` runs inside its Clerk identity lock right after the decision, before any write.
 */
async function signIn(
  clerk: ReturnType<typeof fakeClerk>,
  clerkId: string,
  email: string,
  afterDecision: (kind: Kind) => Promise<void> = async () => {},
) {
  let decided: Kind | null = null;
  const usr = await auth.currentUsrWith({
    currentUser: async () => ({
      id: clerkId,
      fullName: "e2e sign-in",
      imageUrl: "",
      primaryEmailAddressId: "em1",
      primaryEmailAddress: { emailAddress: email },
      emailAddresses: [{ id: "em1", emailAddress: email, verification: { status: "verified" } }],
    }),
    db,
    provisionDeps: provisionDepsFor(clerk),
    afterDecision: async (kind) => {
      decided = kind;
      await afterDecision(kind);
    },
  });
  return { decided: decided as Kind | null, dbBacked: "clerkId" in usr };
}

/** The real Clerk webhook handler, with a fake verifier answering a `user.created` event. */
async function webhook(
  clerk: ReturnType<typeof fakeClerk>,
  clerkId: string,
  email: string,
  afterDecision: (kind: Kind) => Promise<void> = async () => {},
) {
  let decided: Kind | null = null;
  const event = {
    type: "user.created",
    object: "event",
    data: {
      id: clerkId,
      first_name: "e2e",
      last_name: "webhook",
      image_url: "",
      primary_email_address_id: "em1",
      email_addresses: [{ id: "em1", email_address: email, verification: { status: "verified" } }],
    },
  };
  const handler = webhookHandler.createUserWebhookHandler({
    headers: async () => new Headers(),
    createVerifier: () => ({ verify: () => event }),
    db,
    provisionDeps: provisionDepsFor(clerk),
    afterDecision: async (kind) => {
      decided = kind;
      await afterDecision(kind);
    },
  });
  const response = await handler(
    new Request("http://e2e/api/webhooks/user", { method: "POST", body: JSON.stringify(event) }),
  );
  return { decided: decided as Kind | null, status: response.status };
}

describe.skipIf(!Bun.env.E2E_NEON_BRANCH_ID)("account deletion on the E2E branch", () => {
  beforeAll(async () => {
    await guardBranchTarget();

    // Only now load anything that can open a connection.
    orm = await import("drizzle-orm");
    schema = await import("@lib/db/schema-postgres");
    ({ db } = await import("@lib/db"));
    lock = await import("../data/user-lock");
    repo = await import("../data/account.repository");
    auth = await import("@lib/auth");
    webhookHandler = await import("../app/api/webhooks/user/handler");
    logsService = await import("./logs.service");
    flocksService = await import("./flocks.service");
    account = await import("./account.service");
    ready = true;
  });

  afterAll(async () => {
    if (!ready) return;
    const { eq, like, or } = orm;
    const tag = `%${runId}%`;
    await db.delete(schema.eggLog).where(like(schema.eggLog.id, tag));
    await db.delete(schema.expense).where(like(schema.expense.id, tag));
    await db.delete(schema.breed).where(like(schema.breed.id, tag));
    await db.delete(schema.task).where(like(schema.task.id, tag));
    await db.delete(schema.notification).where(like(schema.notification.id, tag));
    await db.delete(schema.session).where(like(schema.session.id, tag));
    await db.delete(schema.account).where(like(schema.account.id, tag));
    await db.delete(schema.flock).where(like(schema.flock.id, tag));
    for (const id of seededUsers) await db.delete(schema.user).where(eq(schema.user.id, id));
    for (const clerkId of seededClerkIds) {
      await db
        .delete(schema.user)
        .where(or(eq(schema.user.clerkId, clerkId), eq(schema.user.secondaryClerkId, clerkId)));
    }
  });

  test("(a) a full run deletes every row of the user and none of another's", async () => {
    expect(ready).toBe(true);
    const target = await seedUser("a1", [`clerk-${runId}-a1`, `clerk-${runId}-a1b`]);
    const other = await seedUser("a2", [`clerk-${runId}-a2`]);
    expect(await remaining(target)).toEqual(SEEDED);

    const clerk = fakeClerk();
    for (const id of [...target.clerkIds, ...other.clerkIds]) clerk.users.add(id);
    const { service, bucket } = serviceWith(clerk);

    expect(await service.deleteAccount(target.clerkIds[0]!, {})).toEqual({ revocation: "not-apple", completion: "done" });
    expect(await remaining(target)).toEqual(NONE);
    expect(await remaining(other)).toEqual(SEEDED);
    expect(clerk.users.has(target.clerkIds[0]!)).toBe(false);
    expect(clerk.users.has(target.clerkIds[1]!)).toBe(false);
    expect(clerk.users.has(other.clerkIds[0]!)).toBe(true);
    expect(bucket.swept).toContain(`uploads/${target.userId}/`);
  });

  test("(b) the final transaction failing midway rolls back; a second finish completes", async () => {
    const target = await seedUser("b1", [`clerk-${runId}-b1`]);
    const clerk = fakeClerk();
    clerk.users.add(target.clerkIds[0]!);

    const failing = serviceWith(clerk, { failFinalAt: 4 });
    expect(await failing.service.deleteAccount(target.clerkIds[0]!, {})).toEqual({
      revocation: "not-apple",
      completion: "scheduled",
    });
    expect(failing.logged).toContain("account_final_delete_failed");
    expect(await remaining(target)).toEqual(SEEDED);
    const [row] = await db.select().from(schema.user).where(orm.eq(schema.user.id, target.userId));
    expect(row?.deletionRequestedAt).not.toBeNull();

    const { service } = serviceWith(clerk);
    expect(await service.finishDeletion(target.userId)).toBe("done");
    expect(await remaining(target)).toEqual(NONE);
  });

  test("(c) a write racing deletion commits first and is deleted; a write after the tombstone is FORBIDDEN", async () => {
    const target = await seedUser("c1", [`clerk-${runId}-c1`]);
    const clerk = fakeClerk();
    clerk.users.add(target.clerkIds[0]!);
    clerk.failOnce.add(target.clerkIds[0]!);
    const { service } = serviceWith(clerk);

    const inserted = deferred();
    const release = deferred();
    const raceLogId = `e2e-log-${runId}-c1-race`;
    const write = lock.withUserWriteLock(db, target.userId, async (tx) => {
      await tx.insert(schema.eggLog).values({ id: raceLogId, count: 2, date: "2026-12-02", flockId: target.flockIds[0]! });
      inserted.resolve();
      await release.promise;
    });
    await inserted.promise;

    // Clerk fails once, so this run stops right after the tombstone.
    const deletion = service.deleteAccount(target.clerkIds[0]!, {}).catch((e: unknown) => e);
    await sleep(300);
    const [before] = await db.select().from(schema.user).where(orm.eq(schema.user.id, target.userId));
    expect(before?.deletionRequestedAt).toBeNull(); // still waiting on the write's lock
    release.resolve();
    await write;
    expect(await deletion).toMatchObject({ code: "INTERNAL_SERVER_ERROR" });

    const [log] = await db.select().from(schema.eggLog).where(orm.eq(schema.eggLog.id, raceLogId));
    expect(log).toBeDefined();
    const [tombstoned] = await db.select().from(schema.user).where(orm.eq(schema.user.id, target.userId));
    expect(tombstoned?.deletionRequestedAt).not.toBeNull();

    const refused = await logsService
      .createLog({ flockId: target.flockIds[0]!, date: "2026-12-03", count: 1 }, target.userId)
      .catch((e: unknown) => e);
    expect(refused).toMatchObject({ code: "FORBIDDEN" });
    const logsNow = await db.select().from(schema.eggLog).where(orm.eq(schema.eggLog.flockId, target.flockIds[0]!));
    expect(logsNow.some((l) => l.date === "2026-12-03")).toBe(false);

    expect(await service.resumeAccountDeletion(target.clerkIds[0]!)).toEqual({ revocation: null, completion: "done" });
    expect(await db.select().from(schema.eggLog).where(orm.eq(schema.eggLog.id, raceLogId))).toEqual([]);
    expect(await remaining(target)).toEqual(NONE);
  });

  test("(d) deleteTombstonedUser leaves an untombstoned row alone", async () => {
    const target = await seedUser("d1", [`clerk-${runId}-d1`]);
    expect(await repo.deleteTombstonedUser(db, target.userId)).toBeNull();
    expect((await remaining(target)).user).toBe(1);
  });

  test("(f) sign-in provisioning racing the no-row branch: either order leaves no row", async () => {
    const clerk = fakeClerk();
    const { service } = serviceWith(clerk);

    // Provisioning holds the identity lock first: its insert commits, deletion then takes the normal path.
    const c5 = `clerk-${runId}-f5`;
    seededClerkIds.push(c5);
    clerk.users.add(c5);
    const paused = deferred();
    const go = deferred();
    const provisioning = signIn(clerk, c5, `${runId}-f5@e2e.flocknerd.test`, async () => {
      paused.resolve();
      await go.promise;
    });
    await paused.promise;
    const deletion = service.deleteAccount(c5, {});
    await sleep(300);
    go.resolve();
    expect(await provisioning).toEqual({ decided: "insert", dbBacked: true });
    expect(await deletion).toEqual({ revocation: "not-apple", completion: "done" });
    expect(await rowsHolding(c5)).toEqual([]);
    expect(clerk.users.has(c5)).toBe(false);

    // Deletion holds the lock first (its Clerk call is held open): the Clerk user is gone, provisioning refuses.
    const c6 = `clerk-${runId}-f6`;
    seededClerkIds.push(c6);
    clerk.users.add(c6);
    const clerkGate = deferred();
    clerk.setGate(clerkGate.promise);
    const deletion2 = service.deleteAccount(c6, {});
    await sleep(300);
    const provisioning2 = signIn(clerk, c6, `${runId}-f6@e2e.flocknerd.test`);
    await sleep(100);
    clerk.setGate(null);
    clerkGate.resolve();
    expect(await deletion2).toEqual({ revocation: "not-apple", completion: "done" });
    expect(await provisioning2).toEqual({ decided: "refuse", dbBacked: false });
    expect(await rowsHolding(c6)).toEqual([]);
  });

  test("(e) the webhook racing deletion: the pending link is refused; a later provisioning is a new, empty account", async () => {
    const target = await seedUser("e1", [`clerk-${runId}-e1`]);
    const second = `clerk-${runId}-e1b`;
    seededClerkIds.push(second);
    const clerk = fakeClerk();
    clerk.users.add(target.clerkIds[0]!);
    clerk.users.add(second);
    // The first run stops after the tombstone (Clerk fails once), so the link meets a tombstoned row.
    clerk.failOnce.add(target.clerkIds[0]!);
    const { service } = serviceWith(clerk);
    const email = `${runId}-e1@e2e.flocknerd.test`;

    const paused = deferred();
    const go = deferred();
    const pending = webhook(clerk, second, email, async () => {
      paused.resolve();
      await go.promise;
    });
    await paused.promise;
    expect(await service.deleteAccount(target.clerkIds[0]!, {}).catch((e: unknown) => e)).toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
    go.resolve();
    expect(await pending).toEqual({ decided: "link", status: 200 });
    const [tombstoned] = await db.select().from(schema.user).where(orm.eq(schema.user.id, target.userId));
    expect(tombstoned?.deletionRequestedAt).not.toBeNull();
    expect(tombstoned?.secondaryClerkId).toBeNull(); // the link was refused

    expect(await service.resumeAccountDeletion(target.clerkIds[0]!)).toEqual({ revocation: null, completion: "done" });
    expect(await remaining(target)).toEqual(NONE);
    expect(await rowsHolding(target.clerkIds[0]!)).toEqual([]);
    expect(await rowsHolding(second)).toEqual([]);
    expect(clerk.users.has(target.clerkIds[0]!)).toBe(false);

    // The second identity was never part of the deleted account: Clerk still has it, and a replay provisions a
    // fresh, empty account (accepted, per the controller's ruling).
    expect(clerk.users.has(second)).toBe(true);
    expect(await webhook(clerk, second, email)).toEqual({ decided: "insert", status: 200 });
    const fresh = await rowsHolding(second);
    expect(fresh).toHaveLength(1);
    expect(fresh[0]!.id).not.toBe(target.userId);
    expect(fresh[0]!.deletionRequestedAt).toBeNull();
    const freshOwned = { userId: fresh[0]!.id, clerkIds: [second], flockIds: target.flockIds };
    expect(await remaining(freshOwned)).toEqual({ ...NONE, user: 1 });
    // A sign-in with it now finds that row; nothing of the deleted account comes back.
    expect(await signIn(clerk, second, email)).toEqual({ decided: null, dbBacked: true });
    expect(await remaining(target)).toEqual(NONE);
  });
});
