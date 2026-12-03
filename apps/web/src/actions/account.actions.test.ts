import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

// users.actions and notifications.actions.
let sessionUser: { id?: string; clerkId?: string | null } | null = { id: "u1", clerkId: "clerk_u1" };
const notificationOwners: Record<string, string> = { n1: "u1", n2: "u2" };

mock.module("@lib/auth", () => ({ currentUsr: async () => sessionUser }));
mock.module("next/cache", () => ({ revalidatePath: () => undefined }));

const updateUser = mock(async (userId: string, data: Record<string, unknown>) => ({
  id: userId,
  ...data,
}));
mock.module("../services/users.service", () => ({ updateUser }));

// The service filters by id and user, and throws NOT_FOUND for someone else's row.
const markNotificationAsRead = mock(async (id: string, userId: string) => {
  if (notificationOwners[id] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
  return { id, read: true };
});
mock.module("../services/notifications.service", () => ({ markNotificationAsRead }));

const users = await import("./users.actions");
const notifications = await import("./notifications.actions");

beforeEach(() => {
  sessionUser = { id: "u1", clerkId: "clerk_u1" };
  for (const m of [updateUser, markNotificationAsRead]) m.mockClear();
});

describe("updateUser", () => {
  test("signed out is Unauthorized", async () => {
    sessionUser = null;
    await expect(users.updateUser({ userId: "u1", name: "A", image: "" })).rejects.toThrow(
      "Unauthorized",
    );
    expect(updateUser).not.toHaveBeenCalled();
  });

  test("a client userId for someone else updates the session user instead", async () => {
    await users.updateUser({ userId: "u2", name: "A", image: "i" });
    expect(updateUser.mock.calls[0]).toEqual(["u1", { name: "A", image: "i" }]);
  });
});

describe("markNotificationAsRead", () => {
  test("signed out is Unauthorized", async () => {
    sessionUser = null;
    await expect(notifications.markNotificationAsRead({ notificationId: "n1" })).rejects.toThrow(
      "Unauthorized",
    );
    expect(markNotificationAsRead).not.toHaveBeenCalled();
  });

  test("another user's notification is NOT_FOUND", async () => {
    await expect(
      notifications.markNotificationAsRead({ notificationId: "n2" }),
    ).rejects.toBeInstanceOf(TRPCError);
    expect(markNotificationAsRead.mock.calls[0]).toEqual(["n2", "u1"]);
  });

  test("the owner marks their notification read", async () => {
    expect(await notifications.markNotificationAsRead({ notificationId: "n1" })).toMatchObject({
      id: "n1",
      read: true,
    });
    expect(markNotificationAsRead.mock.calls[0]).toEqual(["n1", "u1"]);
  });
});
