import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

let sessionUser: { id?: string; clerkId?: string | null } | null = { id: "u1", clerkId: "clerk_u1" };
const breedOwners: Record<string, string> = { b1: "u1", b2: "u2" };

mock.module("@lib/auth", () => ({ currentUsr: async () => sessionUser }));
mock.module("next/cache", () => ({ revalidatePath: () => undefined }));
mock.module("@lib/onboarding", () => ({ FLOCK_ONBOARDING_ROUTE: "/app/onboarding" }));

const assertBreedOwner = mock(async (id: string, userId: string) => {
  if (breedOwners[id] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
});
mock.module("../services/ownership.service", () => ({ assertBreedOwner }));

const saveBreedGroups = mock(async (_u: string, _i: unknown) => ({ currentStep: 4, flockId: "f1" }));
const saveFirstEggLog = mock(async (_u: string, _i: unknown) => ({ currentStep: 5 }));
mock.module("../services/onboarding.service", () => ({ saveBreedGroups, saveFirstEggLog }));

const actions = await import("./onboarding.actions");

const group = { name: "G", breed: "Orpington", description: "", count: 3, averageProduction: 5 };

beforeEach(() => {
  sessionUser = { id: "u1", clerkId: "clerk_u1" };
  for (const m of [assertBreedOwner, saveBreedGroups, saveFirstEggLog]) m.mockClear();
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
    expect(result.success).toBe(false);
    expect(saveBreedGroups).not.toHaveBeenCalled();
  });

  test("own and new groups save for the session user", async () => {
    const input = { groups: [{ ...group, id: "b1" }, group] };
    const result = await actions.saveBreedGroupSetup(input);
    expect(result).toEqual({ success: true, data: { nextStep: 4, flockId: "f1" } });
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
    expect(result.success).toBe(false);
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
  });
});
