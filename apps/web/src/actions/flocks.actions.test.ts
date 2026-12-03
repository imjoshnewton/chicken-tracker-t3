import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

let sessionUser: { id?: string; clerkId?: string | null } | null = { id: "u1", clerkId: "clerk_u1" };
const owners: Record<string, string> = { f1: "u1", f2: "u2" };

mock.module("@lib/auth", () => ({ currentUsr: async () => sessionUser }));
const revalidatePath = mock((_path: string, _type?: string) => undefined);
mock.module("next/cache", () => ({ revalidatePath }));

const assertFlockOwner = mock(async (flockId: string, userId: string) => {
  if (owners[flockId] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
});
const createFlock = mock(async (data: Record<string, unknown>) => ({ id: "new", ...data }));
// The service asserts ownership itself (NOT_FOUND for another user's flock).
const updateFlock = mock(async (id: string, userId: string, data: Record<string, unknown>) => {
  if (owners[id] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
  return { id, ...data };
});
const deleteFlock = mock(async (flockId: string, _userId?: string) => ({ id: flockId, name: "Flock" }));
mock.module("../services/flocks.service", () => ({
  assertFlockOwner,
  createFlock,
  updateFlock,
  deleteFlock,
}));

const actions = await import("./flocks.actions");

const flockInput = { name: "Hens", description: "", type: "chickens", imageUrl: "" };

beforeEach(() => {
  sessionUser = { id: "u1", clerkId: "clerk_u1" };
  for (const m of [assertFlockOwner, createFlock, updateFlock, deleteFlock]) m.mockClear();
  revalidatePath.mockClear();
});

describe("createFlock", () => {
  test("signed out is Unauthorized and creates nothing", async () => {
    sessionUser = null;
    await expect(actions.createFlock(flockInput)).rejects.toThrow("Unauthorized");
    expect(createFlock).not.toHaveBeenCalled();
  });

  test("ignores a client userId and uses the session user", async () => {
    await actions.createFlock({ ...flockInput, userId: "u2" });
    expect(createFlock.mock.calls[0]?.[0]).toEqual({ ...flockInput, userId: "u1" });
  });

  test("extra client fields are not passed through", async () => {
    await actions.createFlock({ ...flockInput, deleted: true, id: "x" } as never);
    const data = createFlock.mock.calls[0]?.[0] ?? {};
    expect(data).not.toHaveProperty("deleted");
    expect(data).not.toHaveProperty("id");
  });
});

describe("updateFlock", () => {
  test("signed out is Unauthorized", async () => {
    sessionUser = null;
    await expect(actions.updateFlock({ id: "f1", ...flockInput })).rejects.toThrow("Unauthorized");
    expect(updateFlock).not.toHaveBeenCalled();
  });

  test("the service's NOT_FOUND for another user's flock propagates", async () => {
    await expect(actions.updateFlock({ id: "f2", ...flockInput })).rejects.toBeInstanceOf(TRPCError);
    expect(updateFlock.mock.calls[0]?.[1]).toBe("u1");
  });

  test("passes the session user, not a client userId, and only the editable fields", async () => {
    await actions.updateFlock({ id: "f1", ...flockInput, userId: "u2" } as never);
    expect(updateFlock.mock.calls[0]).toEqual(["f1", "u1", flockInput]);
  });
});

describe("deleteFlock", () => {
  test("signed out is Unauthorized and deletes nothing", async () => {
    sessionUser = null;
    await expect(actions.deleteFlock({ flockId: "f1" })).rejects.toThrow("Unauthorized");
    expect(deleteFlock).not.toHaveBeenCalled();
  });

  test("another user's flock is NOT_FOUND and not deleted", async () => {
    await expect(actions.deleteFlock({ flockId: "f2" })).rejects.toBeInstanceOf(TRPCError);
    expect(deleteFlock).not.toHaveBeenCalled();
  });

  test("the owner deletes their flock", async () => {
    const result = await actions.deleteFlock({ flockId: "f1" });
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1"]);
    expect(deleteFlock.mock.calls[0]).toEqual(["f1", "u1"]);
    expect(result).toMatchObject({ id: "f1", name: "Flock" });
  });
});

describe("shell revalidation", () => {
  test("createFlock revalidates the /app layout", async () => {
    await actions.createFlock(flockInput);
    expect(revalidatePath).toHaveBeenCalledWith("/app", "layout");
  });

  test("updateFlock revalidates the /app layout", async () => {
    await actions.updateFlock({ id: "f1", ...flockInput });
    expect(revalidatePath).toHaveBeenCalledWith("/app", "layout");
  });

  test("deleteFlock revalidates the /app layout", async () => {
    await actions.deleteFlock({ flockId: "f1" });
    expect(revalidatePath).toHaveBeenCalledWith("/app", "layout");
  });
});
