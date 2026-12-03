import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

type Flock = { id: string; userId: string; deleted: boolean };
let flocks: Record<string, Flock> = {};
let breedFlocks: Record<string, string> = {};
let state: Record<string, unknown> | undefined;
const calls: Array<[string, ...unknown[]]> = [];
const record = (name: string, result: unknown = []) => async (...args: unknown[]) => {
  calls.push([name, ...args.slice(1)]);
  return result;
};

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({
  withTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn({}),
}));
mock.module("../data/onboarding.repository", () => ({
  getUserOnboardingState: async () => state,
  updateUserOnboardingState: async (_db: unknown, _userId: string, values: Record<string, unknown>) => {
    calls.push(["updateState", values]);
    return [{ onboardingCurrentStep: 3, onboardingCompletedAt: "now" }];
  },
}));
mock.module("../data/flocks.repository", () => ({
  getFlockBasic: async (_db: unknown, id: string) => flocks[id],
  updateFlock: record("updateFlock"),
  createFlock: record("createFlock"),
}));
mock.module("../data/breeds.repository", () => ({
  getBreedFlockId: async (_db: unknown, id: string) => breedFlocks[id] ?? null,
  updateBreed: record("updateBreed"),
  createBreed: record("createBreed"),
  deleteBreed: record("deleteBreed"),
}));
mock.module("../data/logs.repository", () => ({
  createLog: record("createLog"),
  deleteLog: record("deleteLog"),
}));
mock.module("./flocks.service", () => ({ getUserFlockLandingPath: async () => "/app/flocks" }));

const service = await import("./onboarding.service");

const named = (name: string) => calls.filter((c) => c[0] === name);
const group = { name: "G", breed: "Orpington", description: "", count: 3, averageProduction: 5 };

beforeEach(() => {
  flocks = {
    mine: { id: "mine", userId: "u1", deleted: false },
    theirs: { id: "theirs", userId: "u2", deleted: false },
  };
  breedFlocks = { myBreed: "mine", theirBreed: "theirs" };
  state = { onboardingContext: {}, defaultFlock: null, onboardingCurrentStep: 2 };
  calls.length = 0;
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
});

describe("completeOnboarding", () => {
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
