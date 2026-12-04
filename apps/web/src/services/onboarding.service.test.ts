import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";
import { ZodError } from "zod";

type Flock = { id: string; userId: string; deleted: boolean };
let flocks: Record<string, Flock> = {};
let breedFlocks: Record<string, string> = {};
type BreedRow = { id: string; name: string; breed: string; description: string; count: number; averageProduction: number; deleted: boolean };
let flockBreeds: Record<string, BreedRow[]> = {};
let state: Record<string, unknown> | undefined;
const calls: Array<[string, ...unknown[]]> = [];
const record = (name: string, result: unknown = []) => async (...args: unknown[]) => {
  calls.push([name, ...args.slice(1)]);
  return result;
};

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
// Tracks whether a read happens inside the (retrying) write callback.
let inTx = false;
let txRuns = 0;
let realTxRuns = 0;
const readsInTx: string[] = [];
const runInTx = async <T>(fn: (tx: unknown) => Promise<T>) => {
  inTx = true;
  try {
    return await fn({});
  } finally {
    inTx = false;
  }
};
mock.module("@lib/db/utils", () => ({
  withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => {
    txRuns++;
    return runInTx(fn);
  },
  runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => {
    realTxRuns++;
    return runInTx(fn);
  },
}));
// The user lock as a recorder: it runs the callback on `fakeTx` (as "in the transaction"), or refuses.
const fakeTx = { tx: "fake" };
let lockRuns = 0;
const lockUsers: string[] = [];
let lockError: unknown = null;
mock.module("../data/user-lock", () => ({
  withUserWriteLock: async <T>(_db: unknown, userId: string, fn: (tx: unknown) => Promise<T>) => {
    lockRuns++;
    lockUsers.push(userId);
    if (lockError) throw lockError;
    inTx = true;
    try {
      return await fn(fakeTx);
    } finally {
      inTx = false;
    }
  },
}));
const noteRead = (name: string) => {
  if (inTx) readsInTx.push(name);
};
mock.module("../data/onboarding.repository", () => ({
  getUserOnboardingState: async () => {
    noteRead("state");
    return state;
  },
  updateUserOnboardingState: async (_db: unknown, _userId: string, values: Record<string, unknown>) => {
    calls.push(["updateState", values]);
    return [{ onboardingCurrentStep: 3, onboardingCompletedAt: "now" }];
  },
  // The shape the real query returns: the user's own active flock with every breed, or null.
  getOwnedFlockWithBreeds: async (_db: unknown, id: string, userId: string) => {
    const found = flocks[id];
    if (!found || found.deleted || found.userId !== userId) return null;
    return { id, name: `Flock ${id}`, type: "chickens", breeds: flockBreeds[id] ?? [] };
  },
}));
mock.module("../data/flocks.repository", () => ({
  getFlockBasic: async (_db: unknown, id: string) => {
    noteRead("flock");
    return flocks[id];
  },
  updateFlock: record("updateFlock"),
  createFlock: record("createFlock"),
}));
mock.module("../data/breeds.repository", () => ({
  getBreedFlockId: async (_db: unknown, id: string) => {
    noteRead("breed");
    return breedFlocks[id] ?? null;
  },
  updateBreed: record("updateBreed"),
  createBreed: record("createBreed"),
  deleteBreed: record("deleteBreed"),
}));
mock.module("../data/logs.repository", () => ({
  createLog: record("createLog"),
  deleteLog: record("deleteLog"),
}));
let activeFlockIds: string[] = [];
mock.module("./flocks.service", () => ({
  getUserFlockLandingPath: async () => "/app/flocks",
  getUserFlockStates: async () => ({ flocks: [], activeFlockIds }),
}));
const assertBreedOwner = mock(async (id: string, userId: string, _dbOrTx?: unknown) => {
  const flockId = breedFlocks[id];
  if (!flockId || flocks[flockId]?.userId !== userId) throw new TRPCError({ code: "NOT_FOUND" });
});
mock.module("./ownership.service", () => ({ assertBreedOwner }));

const service = await import("./onboarding.service");

const named = (name: string) => calls.filter((c) => c[0] === name);
const group = { name: "G", breed: "Orpington", description: "", count: 3, averageProduction: 5 };

beforeEach(() => {
  flocks = {
    mine: { id: "mine", userId: "u1", deleted: false },
    theirs: { id: "theirs", userId: "u2", deleted: false },
  };
  breedFlocks = { myBreed: "mine", theirBreed: "theirs" };
  flockBreeds = {};
  activeFlockIds = [];
  assertBreedOwner.mockClear();
  realTxRuns = 0;
  lockRuns = 0;
  lockUsers.length = 0;
  lockError = null;
  state = { onboardingContext: {}, defaultFlock: null, onboardingCurrentStep: 2 };
  calls.length = 0;
  txRuns = 0;
  readsInTx.length = 0;
});

describe("saveFirstFlock", () => {
  test("a saved flock that isn't the user's is not updated; a new flock is created", async () => {
    state = { ...state, onboardingContext: { flock: { flockId: "theirs" } }, defaultFlock: "theirs" };
    const result = await service.saveFirstFlock("u1", { name: "Hens", description: "", type: "chickens" });
    expect(named("updateFlock")).toEqual([]);
    expect(named("createFlock")).toHaveLength(1);
    expect(result.flockId).not.toBe("theirs");
    const values = named("updateState")[0]?.[1] as Record<string, unknown>;
    expect(values.defaultFlock).toBe(result.flockId);
  });

  test("the user's own saved flock is updated (existing flow)", async () => {
    state = { ...state, onboardingContext: { flock: { flockId: "mine" } }, defaultFlock: "mine" };
    const result = await service.saveFirstFlock("u1", { name: "Hens", description: "", type: "chickens" });
    expect(named("updateFlock")[0]?.[1]).toBe("mine");
    expect(named("createFlock")).toEqual([]);
    expect(result.flockId).toBe("mine");
  });
});

describe("saveBreedGroups", () => {
  test("a foreign default flock counts as no flock", async () => {
    state = { ...state, defaultFlock: "theirs" };
    await expect(service.saveBreedGroups("u1", { groups: [group] })).rejects.toThrow(
      "Create a flock before adding breed groups",
    );
    expect(named("createBreed")).toEqual([]);
  });

  test("a breed id outside the destination flock is NOT_FOUND and not updated", async () => {
    state = { ...state, defaultFlock: "mine" };
    const error = await service
      .saveBreedGroups("u1", { groups: [{ ...group, id: "theirBreed" }] })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TRPCError);
    expect(named("updateBreed")).toEqual([]);
  });

  test("stale saved breeds outside the flock are not deleted; own stale ones are", async () => {
    state = {
      ...state,
      defaultFlock: "mine",
      onboardingContext: {
        flock: { flockId: "mine" },
        breedGroups: [{ id: "theirBreed" }, { id: "oldMine" }],
      },
    };
    breedFlocks.oldMine = "mine";
    await service.saveBreedGroups("u1", { groups: [{ ...group, id: "myBreed" }] });
    expect(named("updateBreed")[0]?.[1]).toMatchObject({ id: "myBreed", flockId: "mine" });
    expect(named("deleteBreed").map((c) => c[1])).toEqual(["oldMine"]);
  });
});

describe("saveFirstEggLog", () => {
  const log = { skipped: false, date: "2026-12-01", count: 3 };

  test("a foreign saved flock counts as no flock", async () => {
    state = { ...state, onboardingContext: { flock: { flockId: "theirs" } } };
    await expect(service.saveFirstEggLog("u1", log)).rejects.toThrow("Create a flock before logging eggs");
    expect(named("createLog")).toEqual([]);
  });

  test("a breed from another flock is NOT_FOUND", async () => {
    state = { ...state, defaultFlock: "mine" };
    const error = await service
      .saveFirstEggLog("u1", { ...log, breedId: "theirBreed" })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TRPCError);
    expect(named("createLog")).toEqual([]);
  });

  test("the owner's log goes into their flock", async () => {
    state = { ...state, defaultFlock: "mine" };
    await service.saveFirstEggLog("u1", { ...log, breedId: "myBreed" });
    expect(named("createLog")[0]?.[1]).toMatchObject({ flockId: "mine", breedId: "myBreed", count: 3 });
  });

  test("saving the first log again replaces it: the earlier log is deleted, so there is only ever one", async () => {
    state = { ...state, defaultFlock: "mine", onboardingContext: { flock: { flockId: "mine" } } };
    await service.saveFirstEggLog("u1", log);
    const firstId = (named("createLog")[0]?.[1] as { id: string }).id;
    const savedContext = (named("updateState")[0]?.[1] as { onboardingContext: { firstEggLog: { logId: string } } })
      .onboardingContext;
    expect(savedContext.firstEggLog.logId).toBe(firstId);
    expect(named("deleteLog")).toEqual([]);

    // Back to step 4, then Continue with the same log: the server reads the stored context.
    state = { ...state, onboardingContext: savedContext };
    await service.saveFirstEggLog("u1", log);
    const created = named("createLog").map((c) => (c[1] as { id: string }).id);
    expect(created).toHaveLength(2);
    expect(named("deleteLog").map((c) => c[1])).toEqual([firstId]);
    const secondContext = (named("updateState")[1]?.[1] as { onboardingContext: { firstEggLog: { logId: string } } })
      .onboardingContext;
    expect(secondContext.firstEggLog.logId).toBe(created[1]!);
    // Live logs: everything created minus everything deleted.
    expect(created.filter((id) => !named("deleteLog").some((c) => c[1] === id))).toEqual([created[1]!]);
  });

  test("skipping after a logged first log deletes it", async () => {
    state = {
      ...state,
      defaultFlock: "mine",
      onboardingContext: { flock: { flockId: "mine" }, firstEggLog: { logId: "old" } },
    };
    await service.saveFirstEggLog("u1", { skipped: true });
    expect(named("deleteLog").map((c) => c[1])).toEqual(["old"]);
    expect(named("createLog")).toEqual([]);
  });

  test("the log keeps the day as sent, whatever the server's zone", async () => {
    state = { ...state, defaultFlock: "mine" };
    await service.saveFirstEggLog("u1", { skipped: false, date: "2026-12-01", count: 3 });
    expect((named("createLog")[0]?.[1] as Record<string, unknown>).date).toBe("2026-12-01");
  });

  test("a date that isn't YYYY-MM-DD is rejected and nothing is logged", async () => {
    state = { ...state, defaultFlock: "mine" };
    const error = await service
      .saveFirstEggLog("u1", { skipped: false, date: "12/01/2026", count: 3 })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ZodError);
    expect((error as ZodError).issues).toEqual([
      expect.objectContaining({ path: ["date"], message: "Choose a log date" }),
    ]);
    expect(named("createLog")).toEqual([]);
  });
});

describe("completeOnboarding", () => {
  test("hands off to Today", async () => {
    state = { ...state, defaultFlock: "mine" };
    await expect(service.completeOnboarding("u1")).resolves.toMatchObject({ handoffPath: "/app" });
  });

  test("a foreign default flock is replaced by the user's own onboarding flock", async () => {
    state = { ...state, defaultFlock: "theirs", onboardingContext: { flock: { flockId: "mine" } } };
    await service.completeOnboarding("u1");
    expect((named("updateState")[0]?.[1] as Record<string, unknown>).defaultFlock).toBe("mine");
  });

  test("an owned default flock is kept", async () => {
    state = { ...state, defaultFlock: "mine" };
    await service.completeOnboarding("u1");
    expect((named("updateState")[0]?.[1] as Record<string, unknown>).defaultFlock).toBe("mine");
  });
});

describe("findOwnedFlockId", () => {
  test("skips foreign and deleted flocks, returns the first owned one", async () => {
    flocks.gone = { id: "gone", userId: "u1", deleted: true };
    expect(await service.findOwnedFlockId("u1", "theirs", "gone", "mine")).toBe("mine");
  });

  test("null when none is owned", async () => {
    expect(await service.findOwnedFlockId("u1", "theirs", null, undefined, "missing")).toBeNull();
  });
});

describe("validation happens before any write", () => {
  test("a foreign breed later in the batch writes nothing", async () => {
    state = { ...state, defaultFlock: "mine" };
    const error = await service
      .saveBreedGroups("u1", { groups: [group, { ...group, id: "myBreed" }, { ...group, id: "theirBreed" }] })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TRPCError);
    expect(calls).toEqual([]);
  });

  test("a foreign egg-log breed writes nothing (old log is not deleted)", async () => {
    state = { ...state, defaultFlock: "mine", onboardingContext: { firstEggLog: { logId: "old" } } };
    await service
      .saveFirstEggLog("u1", { skipped: false, date: "2026-12-01", count: 3, breedId: "theirBreed" })
      .catch(() => undefined);
    expect(calls).toEqual([]);
  });

  test("the reads run inside the user's lock, one lock per save", async () => {
    state = {
      ...state,
      defaultFlock: "mine",
      onboardingContext: { flock: { flockId: "mine" }, breedGroups: [{ id: "myBreed" }], firstEggLog: { logId: "old" } },
    };
    await service.saveFirstFlock("u1", { name: "Hens", description: "", type: "chickens" });
    await service.saveBreedGroups("u1", { groups: [group] });
    await service.saveFirstEggLog("u1", { skipped: false, date: "2026-12-01", count: 3, breedId: "myBreed" });
    expect(lockRuns).toBe(3);
    expect(lockUsers).toEqual(["u1", "u1", "u1"]);
    expect(txRuns + realTxRuns).toBe(0);
    expect(readsInTx).toEqual(expect.arrayContaining(["state", "flock", "breed"]));
    expect(named("deleteLog").map((c) => c[1])).toEqual(["old"]);
  });
});

describe("isFlockMissing", () => {
  test("a named flock is missing when it isn't owned and active; with none, from step 3 on", () => {
    expect(service.isFlockMissing({ contextFlockId: "f", ownedActive: false, storedStep: 1 })).toBe(true);
    expect(service.isFlockMissing({ contextFlockId: "f", ownedActive: true, storedStep: 5 })).toBe(false);
    expect(service.isFlockMissing({ contextFlockId: undefined, ownedActive: false, storedStep: 3 })).toBe(true);
    expect(service.isFlockMissing({ contextFlockId: undefined, ownedActive: false, storedStep: 2 })).toBe(false);
  });
});

describe("getOnboardingStatus", () => {
  const started = "2026-12-01 10:00:00.000";

  test("no active flocks: needs onboarding, no flock, nothing missing", async () => {
    state = { ...state, onboardingCurrentStep: 1 };
    const status = await service.getOnboardingStatus("u1");
    expect(status).toMatchObject({ needsOnboarding: true, flock: null, flockMissing: false, unlockedStep: 1 });
  });

  test("completed: not needed", async () => {
    activeFlockIds = ["mine"];
    state = { ...state, onboardingCompletedAt: "2026-12-02 10:00:00.000", onboardingStartedAt: started };
    expect((await service.getOnboardingStatus("u1")).needsOnboarding).toBe(false);
  });

  test("started, with the onboarding flock as the only active one: needed, with every breed", async () => {
    activeFlockIds = ["mine"];
    const live = { id: "b1", name: "Girls", breed: "Orpington", description: "", count: 3, averageProduction: 250, deleted: false };
    const gone = { ...live, id: "b2", deleted: true };
    flockBreeds.mine = [live, gone];
    state = {
      ...state,
      onboardingStartedAt: started,
      onboardingCurrentStep: 4,
      onboardingContext: { flock: { flockId: "mine" } },
    };
    const status = await service.getOnboardingStatus("u1");
    expect(status.needsOnboarding).toBe(true);
    expect(status.flockMissing).toBe(false);
    expect(status.unlockedStep).toBe(4);
    expect(status.flock?.id).toBe("mine");
    expect(status.flock?.breeds).toEqual([live, gone]);
    expect(status.context).toEqual({ flock: { flockId: "mine" } });
  });

  test("flocks but never started: not needed", async () => {
    activeFlockIds = ["mine"];
    state = { ...state, defaultFlock: "mine", onboardingStartedAt: null };
    expect((await service.getOnboardingStatus("u1")).needsOnboarding).toBe(false);
  });

  test("a foreign or deleted context flock: no flock, missing", async () => {
    flocks.gone = { id: "gone", userId: "u1", deleted: true };
    for (const flockId of ["theirs", "gone"]) {
      state = { ...state, onboardingCurrentStep: 3, onboardingContext: { flock: { flockId } } };
      const status = await service.getOnboardingStatus("u1");
      expect(status.flock).toBeNull();
      expect(status.flockMissing).toBe(true);
    }
  });

  test("a gone context flock is not replaced by the owned default flock", async () => {
    flocks.gone = { id: "gone", userId: "u1", deleted: true };
    state = { ...state, defaultFlock: "mine", onboardingCurrentStep: 4, onboardingContext: { flock: { flockId: "gone" } } };
    const status = await service.getOnboardingStatus("u1");
    expect(status.flock).toBeNull();
    expect(status.flockMissing).toBe(true);
  });

  test("with no context flock, missing from stored step 3 on", async () => {
    state = { ...state, onboardingCurrentStep: 4 };
    expect((await service.getOnboardingStatus("u1")).flockMissing).toBe(true);
    state = { ...state, onboardingCurrentStep: 2 };
    expect((await service.getOnboardingStatus("u1")).flockMissing).toBe(false);
  });

  test("the default flock is shown when there is no context flock", async () => {
    state = { ...state, defaultFlock: "mine", onboardingCurrentStep: 2 };
    expect((await service.getOnboardingStatus("u1")).flock?.id).toBe("mine");
  });

  test("the unlocked step is clamped", async () => {
    state = { ...state, onboardingCurrentStep: 9 };
    expect((await service.getOnboardingStatus("u1")).unlockedStep).toBe(5);
  });

  test("an unknown user throws User not found", async () => {
    state = undefined;
    await expect(service.getOnboardingStatus("u1")).rejects.toThrow("User not found");
  });
});

describe("resetOnboardingFlock", () => {
  const welcome = { setupIntent: "starting_fresh", primaryGoal: "egg_tracking" };

  test("a missing flock resets to step 2, keeping only welcome", async () => {
    flocks.gone = { id: "gone", userId: "u1", deleted: true };
    state = {
      ...state,
      onboardingCurrentStep: 5,
      onboardingContext: {
        welcome,
        flock: { flockId: "gone", name: "Old" },
        breedGroups: [{ id: "b1" }],
        firstEggLog: { skipped: true },
      },
    };
    expect(await service.resetOnboardingFlock("u1")).toEqual({ reset: true });
    expect(lockRuns).toBe(1);
    const writes = named("updateState");
    expect(writes).toHaveLength(1);
    expect(writes[0]?.[1]).toEqual({ onboardingCurrentStep: 2, onboardingContext: { welcome } });
  });

  test("an owned flock: no reset, no write", async () => {
    state = { ...state, onboardingCurrentStep: 5, onboardingContext: { welcome, flock: { flockId: "mine" } } };
    expect(await service.resetOnboardingFlock("u1")).toEqual({ reset: false });
    expect(named("updateState")).toEqual([]);
  });

  test("the state is re-read inside the user's lock", async () => {
    state = { ...state, onboardingCurrentStep: 4 };
    await service.resetOnboardingFlock("u1");
    expect(readsInTx).toContain("state");
  });
});

describe("saveFirstFlock after the flock is gone", () => {
  test("a gone context flock: a new flock, stale groups and log dropped, step 3", async () => {
    flocks.gone = { id: "gone", userId: "u1", deleted: true };
    state = {
      ...state,
      onboardingCurrentStep: 5,
      onboardingContext: {
        welcome: { setupIntent: "starting_fresh", primaryGoal: "egg_tracking" },
        flock: { flockId: "gone" },
        breedGroups: [{ id: "b1" }],
        firstEggLog: { skipped: true },
      },
    };
    const result = await service.saveFirstFlock("u1", { name: "Hens", description: "", type: "chickens" });
    expect(named("createFlock")).toHaveLength(1);
    expect(result.flockId).not.toBe("gone");
    const values = named("updateState")[0]?.[1] as Record<string, unknown>;
    expect(values.onboardingCurrentStep).toBe(3);
    expect(values.onboardingContext).toEqual({
      welcome: { setupIntent: "starting_fresh", primaryGoal: "egg_tracking" },
      flock: { flockId: result.flockId, name: "Hens", description: "", type: "chickens" },
    });
  });

  test("an owned saved flock at step 5 is updated in place and the step stays 5", async () => {
    state = {
      ...state,
      onboardingCurrentStep: 5,
      onboardingContext: { flock: { flockId: "mine" }, breedGroups: [{ id: "myBreed" }] },
    };
    await service.saveFirstFlock("u1", { name: "Hens", description: "", type: "chickens" });
    expect(named("updateFlock")[0]?.[1]).toBe("mine");
    const values = named("updateState")[0]?.[1] as Record<string, unknown>;
    expect(values.onboardingCurrentStep).toBe(5);
    expect((values.onboardingContext as Record<string, unknown>).breedGroups).toEqual([{ id: "myBreed" }]);
  });
});

describe("completeOnboardingForUser", () => {
  test("an owned context flock completes with it as the default flock", async () => {
    state = { ...state, defaultFlock: "theirs", onboardingContext: { flock: { flockId: "mine" } } };
    await expect(service.completeOnboardingForUser("u1")).resolves.toEqual({ completedAt: "now" });
    expect(lockRuns).toBe(1);
    const values = named("updateState")[0]?.[1] as Record<string, unknown>;
    expect(values.defaultFlock).toBe("mine");
    expect(values.onboardingCurrentStep).toBe(5);
    expect(typeof values.onboardingCompletedAt).toBe("string");
  });

  test("a gone context flock refuses even with an owned default flock, before any write", async () => {
    flocks.gone = { id: "gone", userId: "u1", deleted: true };
    state = { ...state, defaultFlock: "mine", onboardingContext: { flock: { flockId: "gone" } } };
    await expect(service.completeOnboardingForUser("u1")).rejects.toThrow("Create a flock before finishing.");
    expect(named("updateState")).toEqual([]);
  });

  test("with no context flock id, the owned default flock completes", async () => {
    state = { ...state, defaultFlock: "mine", onboardingContext: {} };
    await service.completeOnboardingForUser("u1");
    expect((named("updateState")[0]?.[1] as Record<string, unknown>).defaultFlock).toBe("mine");
  });

  test("no owned flock throws before any write", async () => {
    flocks.gone = { id: "gone", userId: "u1", deleted: true };
    state = { ...state, defaultFlock: "theirs", onboardingContext: { flock: { flockId: "gone" } } };
    await expect(service.completeOnboardingForUser("u1")).rejects.toThrow("Create a flock before finishing.");
    expect(named("updateState")).toEqual([]);
  });
});

describe("the ownership-checked save wrappers", () => {
  test("saveBreedGroupsForUser: a foreign breed id is NOT_FOUND and nothing is saved", async () => {
    state = { ...state, defaultFlock: "mine" };
    const error = await service
      .saveBreedGroupsForUser("u1", { groups: [{ ...group, id: "myBreed" }, { ...group, id: " theirBreed " }] })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TRPCError);
    expect((error as TRPCError).code).toBe("NOT_FOUND");
    expect(assertBreedOwner.mock.calls).toEqual([
      ["myBreed", "u1", fakeTx],
      ["theirBreed", "u1", fakeTx],
    ]);
    expect(lockRuns).toBe(1);
    expect(calls).toEqual([]);
  });

  test("saveBreedGroupsForUser: own and new groups save", async () => {
    state = { ...state, defaultFlock: "mine" };
    const result = await service.saveBreedGroupsForUser("u1", { groups: [{ ...group, id: "myBreed" }, group] });
    expect(result.flockId).toBe("mine");
    expect(assertBreedOwner.mock.calls).toEqual([["myBreed", "u1", fakeTx]]);
    expect(lockRuns).toBe(1);
  });

  test("saveFirstEggLogForUser: a foreign breed is NOT_FOUND and nothing is logged", async () => {
    state = { ...state, defaultFlock: "mine" };
    const error = await service
      .saveFirstEggLogForUser("u1", { skipped: false, date: "2026-12-01", count: 3, breedId: "theirBreed" })
      .catch((e: unknown) => e);
    expect((error as TRPCError).code).toBe("NOT_FOUND");
    expect(assertBreedOwner.mock.calls).toEqual([["theirBreed", "u1", fakeTx]]);
    expect(calls).toEqual([]);
  });

  test("saveFirstEggLogForUser: no breed, or a skipped log, needs no breed check", async () => {
    state = { ...state, defaultFlock: "mine" };
    await service.saveFirstEggLogForUser("u1", { skipped: false, date: "2026-12-01", count: 3, breedId: "" });
    await service.saveFirstEggLogForUser("u1", { skipped: true, breedId: "theirBreed" });
    expect(assertBreedOwner).not.toHaveBeenCalled();
    expect(lockRuns).toBe(2);
  });
});

describe("every onboarding write takes the user's lock once", () => {
  const writes: Array<[string, () => Promise<unknown>]> = [
    ["saveWelcomeContext", () => service.saveWelcomeContext("u1", { setupIntent: "starting_fresh", primaryGoal: "egg_tracking" })],
    ["saveFirstFlock", () => service.saveFirstFlock("u1", { name: "Hens", description: "", type: "chickens" })],
    ["saveBreedGroups", () => service.saveBreedGroups("u1", { groups: [group] })],
    ["saveBreedGroupsForUser", () => service.saveBreedGroupsForUser("u1", { groups: [{ ...group, id: "myBreed" }] })],
    ["saveFirstEggLog", () => service.saveFirstEggLog("u1", { skipped: false, date: "2026-12-01", count: 3 })],
    ["saveFirstEggLogForUser", () => service.saveFirstEggLogForUser("u1", { skipped: false, date: "2026-12-01", count: 3, breedId: "myBreed" })],
    ["completeOnboarding", () => service.completeOnboarding("u1")],
    ["completeOnboardingForUser", () => service.completeOnboardingForUser("u1")],
    ["resetOnboardingFlock", () => service.resetOnboardingFlock("u1")],
  ];

  test.each(writes)("%s: one lock, as the user, with the state read inside it", async (_name, run) => {
    state = { ...state, defaultFlock: "mine", onboardingCurrentStep: 4, onboardingContext: {} };
    await run();
    expect(lockRuns).toBe(1);
    expect(lockUsers).toEqual(["u1"]);
    expect(readsInTx).toContain("state");
    expect(txRuns + realTxRuns).toBe(0);
  });

  test.each(writes)("%s: a refused lock (tombstoned account) is FORBIDDEN and writes nothing", async (_name, run) => {
    state = { ...state, defaultFlock: "mine", onboardingCurrentStep: 4, onboardingContext: {} };
    lockError = new TRPCError({ code: "FORBIDDEN", message: "ACCOUNT_DELETION_PENDING" });
    await expect(run()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(calls).toEqual([]);
  });
});
