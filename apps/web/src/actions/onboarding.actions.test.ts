import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

let sessionUser: { id?: string; clerkId?: string | null } | null = { id: "u1", clerkId: "clerk_u1" };
const breedOwners: Record<string, string> = { b1: "u1", b2: "u2" };

mock.module("@lib/auth", () => ({ currentUsr: async () => sessionUser }));
mock.module("next/cache", () => ({ revalidatePath: () => undefined }));
mock.module("@lib/onboarding", () => ({ FLOCK_ONBOARDING_ROUTE: "/app/onboarding" }));

// The breed checks live in the service's ownership-checked wrappers (tested in onboarding.service.test.ts). Here
// the wrappers stand in with the same contract: a foreign breed id throws NOT_FOUND before anything is saved.
const assertBreedOwner = mock(async (id: string, userId: string) => {
  if (breedOwners[id] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
});
const saveBreedGroups = mock(async (_u: string, _i: unknown) => ({ currentStep: 4, flockId: "f1" }));
const saveFirstEggLog = mock(async (_u: string, _i: unknown) => ({ currentStep: 5 }));
const saveBreedGroupsForUser = mock(
  async (userId: string, input: { groups: Array<{ id?: string; name: string }> }) => {
    for (const group of input.groups) {
      const breedId = group.id?.trim();
      if (breedId) await assertBreedOwner(breedId, userId);
    }
    return saveBreedGroups(userId, input);
  },
);
const saveFirstEggLogForUser = mock(async (userId: string, input: { skipped: boolean; breedId?: string }) => {
  const breedId = input.breedId?.trim();
  if (!input.skipped && breedId) await assertBreedOwner(breedId, userId);
  return saveFirstEggLog(userId, input);
});
mock.module("../services/onboarding.service", () => ({ saveBreedGroupsForUser, saveFirstEggLogForUser }));

const actions = await import("./onboarding.actions");

const group = { name: "G", breed: "Orpington", description: "", count: 3, averageProduction: 5 };

beforeEach(() => {
  sessionUser = { id: "u1", clerkId: "clerk_u1" };
  for (const m of [assertBreedOwner, saveBreedGroups, saveFirstEggLog, saveBreedGroupsForUser, saveFirstEggLogForUser]) {
    m.mockClear();
  }
});

describe("saveBreedGroupSetup", () => {
  test("signed out fails and saves nothing", async () => {
    sessionUser = null;
    const result = await actions.saveBreedGroupSetup({ groups: [group] });
    expect(result).toEqual({ success: false, error: "Unauthorized" });
    expect(saveBreedGroups).not.toHaveBeenCalled();
  });

  test("another user's breed id fails and saves nothing", async () => {
    const result = await actions.saveBreedGroupSetup({
      groups: [{ ...group, id: "b1" }, { ...group, id: " b2 " }],
    });
    expect(result).toEqual({ success: false, error: "NOT_FOUND" });
    expect(saveBreedGroups).not.toHaveBeenCalled();
  });

  test("own and new groups save for the session user", async () => {
    const input = { groups: [{ ...group, id: "b1" }, group] };
    const result = await actions.saveBreedGroupSetup(input);
    expect(result).toEqual({ success: true, data: { nextStep: 4, flockId: "f1" } });
    expect(saveBreedGroupsForUser.mock.calls[0]).toEqual(["u1", input]);
    expect(assertBreedOwner.mock.calls).toEqual([["b1", "u1"]]);
    expect(saveBreedGroups.mock.calls[0]).toEqual(["u1", input]);
  });
});

describe("saveOptionalEggLog", () => {
  test("another user's breed id fails and saves nothing", async () => {
    const result = await actions.saveOptionalEggLog({
      skipped: false,
      date: "2026-01-01",
      count: 3,
      breedId: "b2",
    });
    expect(result).toEqual({ success: false, error: "NOT_FOUND" });
    expect(saveFirstEggLog).not.toHaveBeenCalled();
  });

  test("no breed, or a skipped log, needs no breed check", async () => {
    await actions.saveOptionalEggLog({ skipped: false, date: "2026-01-01", count: 3, breedId: "" });
    await actions.saveOptionalEggLog({ skipped: true, breedId: "b2" });
    expect(assertBreedOwner).not.toHaveBeenCalled();
    expect(saveFirstEggLog).toHaveBeenCalledTimes(2);
  });

  test("own breed saves", async () => {
    const result = await actions.saveOptionalEggLog({
      skipped: false,
      date: "2026-01-01",
      count: 3,
      breedId: "b1",
    });
    expect(result).toEqual({ success: true, data: { nextStep: 5 } });
    expect(saveFirstEggLogForUser.mock.calls[0]?.[0]).toBe("u1");
  });
});
