/**
 * Chore completion against a real database. Runs ONLY on a disposable Neon branch:
 * the whole file is skipped unless `E2E_NEON_BRANCH_ID` is set, and before anything is
 * imported or written, `beforeAll` requires the e2e harness's `assertBranchTarget()`
 * (every DB URL points at the branch's endpoint, which the Neon API reports on that branch)
 * plus a local endpoint check. Run it only through the harness:
 *   E2E_HARNESS="$TMPDIR/fn-e2e" bash "$TMPDIR/fn-e2e/with-branch.sh" \
 *     bun test src/services/tasks.service.integration.test.ts
 * It seeds its own user, flock and tasks tagged with a run id and removes them afterwards.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, setSystemTime, test } from "bun:test";

type Service = typeof import("./tasks.service");
type Repo = typeof import("../data/tasks.repository");
type DbModule = typeof import("@lib/db");
type Schema = typeof import("@lib/db/schema-postgres");
type Orm = typeof import("drizzle-orm");
type Shared = typeof import("@flocknerd/shared");

const runId = `t2-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const userId = `e2e-user-${runId}`;
const flockId = `e2e-flock-${runId}`;

let service: Service;
let realRepo: Repo;
let db: DbModule["db"];
let schema: Schema;
let orm: Orm;
let shared: Shared;
let ready = false;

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

  // Local check first: every configured DB URL must name the branch endpoint.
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

  // The harness check (Neon API: endpoint is on E2E_NEON_BRANCH_ID). Throws on failure.
  const { assertBranchTarget } = (await import(`${harness}/branch-target.ts`)) as {
    assertBranchTarget: () => Promise<void> | void;
  };
  await assertBranchTarget();
}

async function seedTask(title: string, dueDate: string, recurrence: string, description = runId) {
  const id = `e2e-task-${runId}-${Math.random().toString(36).slice(2, 10)}`;
  await realRepo.createTask(db, { id, title, description, dueDate, recurrence, flockId, userId });
  return id;
}

async function row(id: string) {
  return realRepo.getTaskById(db, id);
}

/** Tasks in the run's flock with `description`, other than `originalId`. */
async function successors(originalId: string, description = runId) {
  const { and, eq, ne } = orm;
  return db
    .select()
    .from(schema.task)
    .where(
      and(
        eq(schema.task.flockId, flockId),
        eq(schema.task.description, description),
        ne(schema.task.id, originalId),
      ),
    );
}

describe.skipIf(!Bun.env.E2E_NEON_BRANCH_ID)("tasks.service on the E2E branch", () => {
  beforeAll(async () => {
    await guardBranchTarget();

    // Only now load anything that can open a connection.
    orm = await import("drizzle-orm");
    shared = await import("@flocknerd/shared");
    schema = await import("@lib/db/schema-postgres");
    ({ db } = await import("@lib/db"));
    realRepo = { ...(await import("../data/tasks.repository")) };
    service = await import("./tasks.service");

    await db.insert(schema.user).values({ id: userId, name: `e2e ${runId}` });
    await db.insert(schema.flock).values({
      id: flockId,
      name: `e2e-${runId}`,
      imageUrl: "",
      type: "chicken",
      userId,
    });
    ready = true;
  });

  afterAll(async () => {
    if (!ready) return;
    const { eq } = orm;
    await db.delete(schema.task).where(eq(schema.task.flockId, flockId));
    await db.delete(schema.flock).where(eq(schema.flock.id, flockId));
    await db.delete(schema.user).where(eq(schema.user.id, userId));
  });

  // Completion time is pinned: a successor is its chore's first scheduled time after completion.
  beforeEach(() => setSystemTime(new Date("2026-12-03T06:00:00.000Z")));
  afterEach(() => setSystemTime());

  test("a daily chore completed twice in sequence has one successor", async () => {
    expect(ready).toBe(true);
    const id = await seedTask(`seq-${runId}`, "2026-12-03 07:00:00.000", "daily", `seq-${runId}`);
    await service.markTaskAsComplete(id, "daily", userId);
    const again = await service.markTaskAsComplete(id, "daily", userId);
    expect(again?.completed).toBe(true);
    const next = await successors(id, `seq-${runId}`);
    expect(next).toHaveLength(1);
    expect(shared.utcTimestamp(shared.utcTimestampToDate(next[0]!.dueDate)!)).toBe(
      "2026-12-04 07:00:00.000",
    );
  });

  test("five concurrent completions make exactly one successor", async () => {
    expect(ready).toBe(true);
    const id = await seedTask(`par-${runId}`, "2026-12-03 07:00:00.000", "daily", `par-${runId}`);
    await Promise.all(
      Array.from({ length: 5 }, () => service.markTaskAsComplete(id, "daily", userId)),
    );
    expect((await row(id))?.completed).toBe(true);
    expect(await successors(id, `par-${runId}`)).toHaveLength(1);
  });

  test("a failing successor insert rolls the completion back", async () => {
    const id = await seedTask(`rb-${runId}`, "2026-12-03 07:00:00.000", "daily", `rb-${runId}`);
    mock.module("../data/tasks.repository", () => ({
      ...realRepo,
      createTask: async () => {
        throw new Error("successor insert failed");
      },
    }));
    try {
      await expect(service.markTaskAsComplete(id, "daily", userId)).rejects.toThrow(
        "successor insert failed",
      );
    } finally {
      mock.module("../data/tasks.repository", () => ({ ...realRepo }));
    }
    const after = await row(id);
    expect(after?.completed).toBe(false);
    expect(after?.completedAt).toBeNull();
    expect(await successors(id, `rb-${runId}`)).toHaveLength(0);
  });

  test.each([
    ["monthly", "2027-01-31 15:00:00.000", "2027-02-28 15:00:00.000"],
    ["yearly", "2028-02-29 15:00:00.000", "2029-02-28 15:00:00.000"],
  ])("%s from %s comes back %s", async (recurrence, due, expected) => {
    const tag = `${recurrence}-${runId}`;
    const id = await seedTask(tag, due, recurrence, tag);
    await service.markTaskAsComplete(id, "", userId);
    const next = await successors(id, tag);
    expect(next).toHaveLength(1);
    // Postgres returns `timestamp(3)` without trailing zero milliseconds; compare as instants.
    expect(shared.utcTimestamp(shared.utcTimestampToDate(next[0]!.dueDate)!)).toBe(expected);
    expect(next[0]!.recurrence).toBe(recurrence);
  });

  test("an edit racing a completion never reopens the chore (20 rounds)", async () => {
    const due = "2026-12-03 07:00:00.000";
    for (let n = 0; n < 20; n++) {
      const tag = `race-${n}-${runId}`;
      const id = await seedTask(`race-${n}`, due, "weekly", tag);
      await Promise.all([
        service.updateTask(
          {
            id,
            title: `edited-${n}`,
            description: tag,
            dueDate: shared.utcTimestampToDate(due)!,
            recurrence: "weekly",
            status: "Incomplete",
            completed: false,
          },
          userId,
        ),
        service.markTaskAsComplete(id, "weekly", userId),
      ]);
      const after = await row(id);
      expect(after?.completed).toBe(true);
      expect(after?.title).toBe(`edited-${n}`);
      expect(await successors(id, tag)).toHaveLength(1);
    }
  }, 60_000);

  test("the public chore path (createTaskForUser) takes the user lock once and completes within 5 s", async () => {
    const title = `public-${runId}`;
    // A self-wait (a second lock or transaction waiting on the first) would hang; the race turns that into a failure.
    const created = await Promise.race([
      service.createTaskForUser(
        {
          flockId,
          title,
          description: `public-${runId}`,
          dueDate: shared.utcTimestampToDate("2026-12-03 07:00:00.000")!,
          recurrence: "never",
        },
        userId,
      ),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("createTaskForUser did not finish within 5 s")), 5_000),
      ),
    ]);
    expect(created.userId).toBe(userId);
    const stored = await row(created.id);
    expect(stored?.title).toBe(title);
    expect(stored?.flockId).toBe(flockId);
  }, 10_000);
});
