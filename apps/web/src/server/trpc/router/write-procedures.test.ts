import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

// The write procedures, called through their routers: auth, the caller's
// identity and the input schemas. The services are mocked.
const updateLog = mock(async (..._args: unknown[]) => ({ id: "l1" }));
const updateExpense = mock(async (..._args: unknown[]) => ({ id: "e1" }));

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("../../../services/logs.service", () => ({ updateLog }));
mock.module("../../../services/expenses.service", () => ({ updateExpense }));

const { logsRouter } = await import("./logs");
const { expensesRouter } = await import("./expenses");

/** Resolves the session user for the known Clerk id, nobody otherwise. */
const fakeDb = (clerkId: string | null) => ({
  select: () => ({
    from: () => ({
      where: () => ({
        limit: async () => (clerkId === "clerk_u1" ? [{ id: "u1" }] : []),
      }),
    }),
  }),
});

const ctx = (userId: string | null) => ({ auth: { userId }, db: fakeDb(userId) }) as never;
const logs = (userId: string | null = "clerk_u1") => logsRouter.createCaller(ctx(userId));
const expenses = (userId: string | null = "clerk_u1") => expensesRouter.createCaller(ctx(userId));

async function code(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  return (error as TRPCError).code;
}

const badDates: unknown[] = ["2026-02-30", "2026-12-1", "2026-12-01T00:00:00Z", new Date(2026, 11, 1)];

describe("logs.updateLog", () => {
  const valid = { id: "l1", date: "2026-12-01", count: 4, breedId: null, notes: "" };

  beforeEach(() => updateLog.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(logs(null).updateLog(valid))).toBe("UNAUTHORIZED");
    expect(await code(logs("clerk_unknown").updateLog(valid))).toBe("UNAUTHORIZED");
    expect(updateLog).not.toHaveBeenCalled();
  });

  test("the service gets the session user, never one from the input", async () => {
    await logs().updateLog({ ...valid, userId: "u2" } as never);
    expect(updateLog.mock.calls[0]?.[1]).toBe("u1");
    expect(updateLog.mock.calls[0]?.[0]).toEqual(valid);
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    expect(await code(logs().updateLog({ ...valid, id: "" }))).toBe("BAD_REQUEST");
    expect(await code(logs().updateLog({ ...valid, breedId: "" }))).toBe("BAD_REQUEST");
    expect(updateLog).not.toHaveBeenCalled();
  });

  test("only real YYYY-MM-DD dates pass", async () => {
    for (const date of badDates) {
      expect(await code(logs().updateLog({ ...valid, date } as never))).toBe("BAD_REQUEST");
    }
    expect(updateLog).not.toHaveBeenCalled();
  });

  test("count is a whole number from 0 to 999", async () => {
    for (const count of [-1, 1000, 1.5]) {
      expect(await code(logs().updateLog({ ...valid, count }))).toBe("BAD_REQUEST");
    }
    expect(updateLog).not.toHaveBeenCalled();
    await logs().updateLog({ ...valid, count: 0 });
    await logs().updateLog({ ...valid, count: 999 });
    expect(updateLog).toHaveBeenCalledTimes(2);
  });

  test("notes are at most 500 characters", async () => {
    expect(await code(logs().updateLog({ ...valid, notes: "a".repeat(501) }))).toBe("BAD_REQUEST");
    expect(updateLog).not.toHaveBeenCalled();
    await logs().updateLog({ ...valid, notes: "a".repeat(500) });
    expect(updateLog).toHaveBeenCalledTimes(1);
  });
});

describe("expenses.updateExpense", () => {
  const valid = { id: "e1", date: "2026-12-01", amount: 12.5, category: "feed", memo: "" };

  beforeEach(() => updateExpense.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(expenses(null).updateExpense(valid))).toBe("UNAUTHORIZED");
    expect(await code(expenses("clerk_unknown").updateExpense(valid))).toBe("UNAUTHORIZED");
    expect(updateExpense).not.toHaveBeenCalled();
  });

  test("the service gets the session user, never one from the input", async () => {
    await expenses().updateExpense({ ...valid, userId: "u2" } as never);
    expect(updateExpense.mock.calls[0]?.[1]).toBe("u1");
    expect(updateExpense.mock.calls[0]?.[0]).toEqual(valid);
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    expect(await code(expenses().updateExpense({ ...valid, id: "" }))).toBe("BAD_REQUEST");
    expect(await code(expenses().updateExpense({ ...valid, amount: "12" } as never))).toBe("BAD_REQUEST");
    expect(updateExpense).not.toHaveBeenCalled();
  });

  test("only real YYYY-MM-DD dates pass", async () => {
    for (const date of badDates) {
      expect(await code(expenses().updateExpense({ ...valid, date } as never))).toBe("BAD_REQUEST");
    }
    expect(updateExpense).not.toHaveBeenCalled();
  });

  test("amount is positive, finite and at most 1,000,000", async () => {
    for (const amount of [0, -1, Infinity, 1_000_000.01]) {
      expect(await code(expenses().updateExpense({ ...valid, amount }))).toBe("BAD_REQUEST");
    }
    expect(updateExpense).not.toHaveBeenCalled();
    await expenses().updateExpense({ ...valid, amount: 1_000_000 });
    expect(updateExpense).toHaveBeenCalledTimes(1);
  });

  test("memo is at most 500 characters", async () => {
    expect(await code(expenses().updateExpense({ ...valid, memo: "a".repeat(501) }))).toBe("BAD_REQUEST");
    expect(updateExpense).not.toHaveBeenCalled();
    await expenses().updateExpense({ ...valid, memo: "a".repeat(500) });
    expect(updateExpense).toHaveBeenCalledTimes(1);
  });

  test("category is 1 to 255 characters after trimming", async () => {
    for (const category of ["", "   ", "a".repeat(256)]) {
      expect(await code(expenses().updateExpense({ ...valid, category }))).toBe("BAD_REQUEST");
    }
    expect(updateExpense).not.toHaveBeenCalled();
    await expenses().updateExpense({ ...valid, category: "a".repeat(255) });
    expect(updateExpense).toHaveBeenCalledTimes(1);
  });
});
