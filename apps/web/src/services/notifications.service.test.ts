import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

let updated: { id: string }[] = [];
const markRepo = mock(
  async (_tx: unknown, _notificationId: string, _userId: string) => updated,
);

let transactions = 0;
mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({
  withTransaction: async (fn: (tx: unknown) => Promise<unknown>) => {
    transactions += 1;
    return fn({});
  },
}));
mock.module("../data/notifications.repository", () => ({
  getNotificationsByUserId: mock(async () => []),
  getUnreadNotificationsByUserId: mock(async () => []),
  markNotificationAsRead: markRepo,
}));

const { markNotificationAsRead } = await import("./notifications.service");

describe("markNotificationAsRead", () => {
  beforeEach(() => {
    updated = [];
    transactions = 0;
    markRepo.mockClear();
  });

  test("nothing updated (not the caller's notification) is NOT_FOUND, tried once", async () => {
    const error = await markNotificationAsRead("n1", "u1").then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(TRPCError);
    expect((error as TRPCError).code).toBe("NOT_FOUND");
    expect(markRepo).toHaveBeenCalledTimes(1);
    expect(transactions).toBe(1);
  });

  test("an updated row is returned", async () => {
    updated = [{ id: "n1" }];
    expect((await markNotificationAsRead("n1", "u1")).id).toBe("n1");
  });

  test("the repository receives the notification id and the user id", async () => {
    updated = [{ id: "n1" }];
    await markNotificationAsRead("n1", "u1");
    expect(markRepo.mock.calls[0]?.[1]).toBe("n1");
    expect(markRepo.mock.calls[0]?.[2]).toBe("u1");
  });
});
