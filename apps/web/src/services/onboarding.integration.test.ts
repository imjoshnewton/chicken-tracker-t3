/**
 * The app's onboarding procedures against a real database. Runs ONLY on a disposable Neon branch: the whole file
 * is skipped unless `E2E_NEON_BRANCH_ID` is set, and before anything is imported or written, `beforeAll` requires
 * the e2e harness's `assertBranchTarget()` (every DB URL points at the branch's endpoint, which the Neon API
 * reports on that branch) plus a local endpoint check. Run it only through the harness, under each zone:
 *   TZ=America/Los_Angeles E2E_HARNESS="$TMPDIR/fn-e2e" bash "$TMPDIR/fn-e2e/with-branch.sh" \
 *     bun test src/services/onboarding.integration.test.ts
 *   TZ=Pacific/Auckland E2E_HARNESS="$TMPDIR/fn-e2e" bash "$TMPDIR/fn-e2e/with-branch.sh" \
 *     bun test src/services/onboarding.integration.test.ts
 * It seeds its own users and flocks tagged with a run id and removes them afterwards.
 */
import { afterAll, beforeAll, describe, expect, setSystemTime, test } from "bun:test";
import type { TRPCError } from "@trpc/server";

type DbModule = typeof import("@lib/db");
type Schema = typeof import("@lib/db/schema-postgres");
type Orm = typeof import("drizzle-orm");
type Shared = typeof import("@flocknerd/shared");
type AppRouter = typeof import("../server/trpc/router/_app")["appRouter"];

const runId = `ob-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

let db: DbModule["db"];
let schema: Schema;
let orm: Orm;
let shared: Shared;
let appRouter: AppRouter;
let ready = false;
const userIds: string[] = [];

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

/** A run-tagged user (and, when asked, an onboarding flock at `step`); returns its ids and a caller. */
async function seedUser(tag: string, opts: { flock?: boolean; step?: number } = {}) {
  const userId = `e2e-user-${runId}-${tag}`;
  const clerkId = `e2e-clerk-${runId}-${tag}`;
  const flockId = `e2e-flock-${runId}-${tag}`;
  userIds.push(userId);
  await db.insert(schema.user).values({
    id: userId,
    clerkId,
    name: `e2e ${runId}`,
    ...(opts.flock
      ? {
          defaultFlock: flockId,
          onboardingStartedAt: "2026-12-01 10:00:00.000",
          onboardingCurrentStep: opts.step ?? 4,
          onboardingContext: { flock: { flockId, name: `e2e-${runId}`, type: "chickens" } },
        }
      : {}),
  });
  if (opts.flock) {
    await db.insert(schema.flock).values({
      id: flockId,
      name: `e2e-${runId}`,
      imageUrl: "",
      type: "chickens",
      userId,
    });
  }
  const caller = appRouter.createCaller({ auth: { userId: clerkId }, db } as never);
  return { userId, flockId, caller };
}

async function userRow(userId: string) {
  const { eq } = orm;
  const [row] = await db.select().from(schema.user).where(eq(schema.user.id, userId)).limit(1);
  return row!;
}

async function errorOf(promise: Promise<unknown>) {
  return promise.then(
    () => null,
    (e: unknown) => e as TRPCError,
  );
}

const welcome = { setupIntent: "starting_fresh", primaryGoal: "egg_tracking" } as const;
const group = { name: "Girls", breed: "Orpington", description: "", count: 3, averageProduction: 0.7 };

describe.skipIf(!Bun.env.E2E_NEON_BRANCH_ID)("onboarding procedures on the E2E branch", () => {
  beforeAll(async () => {
    await guardBranchTarget();

    // Only now load anything that can open a connection.
    orm = await import("drizzle-orm");
    shared = await import("@flocknerd/shared");
    schema = await import("@lib/db/schema-postgres");
    ({ db } = await import("@lib/db"));
    ({ appRouter } = await import("../server/trpc/router/_app"));
    ready = true;
  });

  afterAll(async () => {
    setSystemTime();
    if (!ready) return;
    const { eq, inArray } = orm;
    for (const userId of userIds) {
      const flocks = await db.select({ id: schema.flock.id }).from(schema.flock).where(eq(schema.flock.userId, userId));
      const flockIds = flocks.map((f) => f.id);
      if (flockIds.length > 0) {
        await db.delete(schema.eggLog).where(inArray(schema.eggLog.flockId, flockIds));
        await db.delete(schema.breed).where(inArray(schema.breed.flockId, flockIds));
        await db.delete(schema.flock).where(inArray(schema.flock.id, flockIds));
      }
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    }
  });

  test.each([
    ["America/Los_Angeles", "2026-12-04T07:30:00Z", "2026-12-03"],
    ["Pacific/Auckland", "2026-12-03T11:30:00Z", "2026-12-04"],
  ])("the first egg log keeps the phone's day (%s clock)", async (zone, instant, zoneDay) => {
    expect(ready).toBe(true);
    const { userId, caller } = await seedUser(`day-${zone.replace("/", "-")}`, { flock: true, step: 4 });
    setSystemTime(new Date(instant));
    let today: string;
    try {
      today = shared.todayDateOnly();
    } finally {
      setSystemTime();
    }
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === zone) expect(today).toBe(zoneDay);

    const form = { ...shared.eggLogFormFrom(undefined, today), mode: "log" as const, countText: "4" };
    const submission = shared.eggLogSubmission(form, today, []);
    if (!submission.ok) throw new Error(`submission failed: ${submission.error}`);
    expect(await caller.onboarding.saveFirstEggLog(submission.input)).toEqual({ unlockedStep: 5 });

    const { eq } = orm;
    const logId = ((await userRow(userId)).onboardingContext as { firstEggLog?: { logId?: string } }).firstEggLog?.logId;
    expect(logId).toBeString();
    const [log] = await db.select().from(schema.eggLog).where(eq(schema.eggLog.id, logId!)).limit(1);
    expect(log?.date).toBe(today);
  });

  test("a flock deleted at step 5: finish refuses, reset sends setup back, and it completes with a new flock", async () => {
    expect(ready).toBe(true);
    const { userId, caller } = await seedUser("recover");
    const { eq } = orm;

    await caller.onboarding.saveWelcome(welcome);
    const first = await caller.onboarding.saveFirstFlock({ name: `e2e-${runId}`, description: "", type: "chickens" });
    await caller.onboarding.saveBreedGroups({ groups: [group] });
    expect(await caller.onboarding.saveFirstEggLog({ skipped: true })).toEqual({ unlockedStep: 5 });

    await db.update(schema.flock).set({ deleted: true }).where(eq(schema.flock.id, first.flockId));

    const finishError = await errorOf(caller.onboarding.finish());
    expect(finishError?.code).toBe("PRECONDITION_FAILED");
    expect((await userRow(userId)).onboardingCompletedAt).toBeNull();

    const state = await caller.onboarding.getState();
    expect(state.flockMissing).toBe(true);
    expect(state.flock).toBeNull();
    expect(state.unlockedStep).toBe(5);

    expect(await caller.onboarding.resetFlock()).toEqual({ reset: true });
    const afterReset = await userRow(userId);
    expect(afterReset.onboardingCurrentStep).toBe(2);
    expect(afterReset.onboardingContext).toEqual({ welcome });

    const second = await caller.onboarding.saveFirstFlock({ name: `e2e-${runId}-2`, description: "", type: "chickens" });
    expect(second.flockId).not.toBe(first.flockId);
    expect(second.unlockedStep).toBe(3);
    await caller.onboarding.saveBreedGroups({ groups: [group] });
    await caller.onboarding.saveFirstEggLog({ skipped: true });
    const done = await caller.onboarding.finish();
    expect(done.completedAt).toBeTruthy();

    const finished = await userRow(userId);
    expect(finished.onboardingCompletedAt).not.toBeNull();
    expect(finished.defaultFlock).toBe(second.flockId);
  });

  test("a flock deleted at step 3, then saved again without reset: step 3 and the stale groups are gone", async () => {
    expect(ready).toBe(true);
    const { userId, caller } = await seedUser("resave");
    const { eq } = orm;

    await caller.onboarding.saveWelcome(welcome);
    const first = await caller.onboarding.saveFirstFlock({ name: `e2e-${runId}`, description: "", type: "chickens" });
    expect(await caller.onboarding.saveBreedGroups({ groups: [group] })).toMatchObject({ unlockedStep: 4 });

    await db.update(schema.flock).set({ deleted: true }).where(eq(schema.flock.id, first.flockId));

    const again = await caller.onboarding.saveFirstFlock({ name: `e2e-${runId}-2`, description: "", type: "chickens" });
    expect(again.flockId).not.toBe(first.flockId);
    expect(again.unlockedStep).toBe(3);
    const row = await userRow(userId);
    expect(row.onboardingCurrentStep).toBe(3);
    const context = row.onboardingContext as Record<string, unknown>;
    expect(context.breedGroups).toBeUndefined();
    expect(context.firstEggLog).toBeUndefined();
    expect(context.flock).toMatchObject({ flockId: again.flockId });
  });
});
