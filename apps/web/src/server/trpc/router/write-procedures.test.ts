import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

// The write procedures, called through their routers: auth, the caller's
// identity and the input schemas. The services are mocked.
const updateLog = mock(async (..._args: unknown[]) => ({ id: "l1" }));
const updateExpense = mock(async (..._args: unknown[]) => ({ id: "e1" }));

const createTaskForUser = mock(async (..._args: unknown[]) => ({ id: "t1" }));

const createBreedPhotoUpload = mock(async (..._args: unknown[]) => ({
  uploadUrl: "https://signed",
  headers: {},
  downloadUrl: "https://download",
  expiresAt: "2026-12-03T12:10:00.000Z",
}));

const confirmBreedPhotoUpload = mock(async (..._args: unknown[]) => ({ downloadUrl: "https://download" }));

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("../../../services/logs.service", () => ({ updateLog }));
mock.module("../../../services/expenses.service", () => ({ updateExpense }));
mock.module("../../../services/tasks.service", () => ({ createTaskForUser }));
mock.module("../../../services/breeds.service", () => ({}));
mock.module("../../../services/photos.service", () => ({ createBreedPhotoUpload, confirmBreedPhotoUpload }));

const { logsRouter } = await import("./logs");
const { expensesRouter } = await import("./expenses");
const { tasksRouter } = await import("./tasks");
const { breedsRouter } = await import("./breeds");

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
const tasks = (userId: string | null = "clerk_u1") => tasksRouter.createCaller(ctx(userId));
const breeds = (userId: string | null = "clerk_u1") => breedsRouter.createCaller(ctx(userId));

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

  test("amount takes any number createExpense takes, so a legacy expense can be saved", async () => {
    for (const amount of [0, -1, 1_000_000.01, 1_000_000]) {
      await expenses().updateExpense({ ...valid, amount });
      expect(updateExpense.mock.calls.at(-1)?.[0]).toMatchObject({ amount });
    }
    expect(updateExpense).toHaveBeenCalledTimes(4);
    expect(await code(expenses().updateExpense({ ...valid, amount: Number.NaN }))).toBe("BAD_REQUEST");
    expect(updateExpense).toHaveBeenCalledTimes(4);
  });

  test("memo is at most 500 characters", async () => {
    expect(await code(expenses().updateExpense({ ...valid, memo: "a".repeat(501) }))).toBe("BAD_REQUEST");
    expect(updateExpense).not.toHaveBeenCalled();
    await expenses().updateExpense({ ...valid, memo: "a".repeat(500) });
    expect(updateExpense).toHaveBeenCalledTimes(1);
  });

  test("category takes any text createExpense can store: empty, or up to the 255-character column", async () => {
    for (const category of ["", "   ", "a".repeat(255), ` ${"a".repeat(255)} `]) {
      await expenses().updateExpense({ ...valid, category });
    }
    expect(updateExpense).toHaveBeenCalledTimes(4);
    expect(await code(expenses().updateExpense({ ...valid, category: "a".repeat(256) }))).toBe("BAD_REQUEST");
    expect(updateExpense).toHaveBeenCalledTimes(4);
  });
});

describe("tasks.createTask", () => {
  const valid = {
    flockId: "f1",
    title: "Clean coop",
    description: "",
    dueDate: new Date(2026, 11, 4),
    recurrence: "",
  };

  beforeEach(() => createTaskForUser.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(tasks(null).createTask(valid))).toBe("UNAUTHORIZED");
    expect(await code(tasks("clerk_unknown").createTask(valid))).toBe("UNAUTHORIZED");
    expect(createTaskForUser).not.toHaveBeenCalled();
  });

  test("the service gets the session user, never one from the input", async () => {
    await tasks().createTask({ ...valid, userId: "u2" } as never);
    expect(createTaskForUser.mock.calls[0]?.[1]).toBe("u1");
    expect(createTaskForUser.mock.calls[0]?.[0]).toEqual(valid);
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    expect(await code(tasks().createTask({ ...valid, flockId: "" }))).toBe("BAD_REQUEST");
    expect(createTaskForUser).not.toHaveBeenCalled();
  });

  test("title is 1 to 255 characters after trimming", async () => {
    for (const title of ["", "   ", "a".repeat(256)]) {
      expect(await code(tasks().createTask({ ...valid, title }))).toBe("BAD_REQUEST");
    }
    expect(createTaskForUser).not.toHaveBeenCalled();
    await tasks().createTask({ ...valid, title: ` ${"a".repeat(255)} ` });
    expect(createTaskForUser.mock.calls[0]?.[0]).toMatchObject({ title: "a".repeat(255) });
  });

  test("description is at most 255 characters", async () => {
    expect(await code(tasks().createTask({ ...valid, description: "a".repeat(256) }))).toBe("BAD_REQUEST");
    expect(createTaskForUser).not.toHaveBeenCalled();
    await tasks().createTask({ ...valid, description: "a".repeat(255) });
    expect(createTaskForUser).toHaveBeenCalledTimes(1);
  });

  test("dueDate must be a Date, not a string", async () => {
    expect(await code(tasks().createTask({ ...valid, dueDate: "2026-12-04" } as never))).toBe("BAD_REQUEST");
    expect(await code(tasks().createTask({ ...valid, dueDate: new Date("nope") }))).toBe("BAD_REQUEST");
    expect(createTaskForUser).not.toHaveBeenCalled();
    await tasks().createTask(valid);
    expect(createTaskForUser).toHaveBeenCalledTimes(1);
  });

  test("recurrence is at most 16 characters", async () => {
    expect(await code(tasks().createTask({ ...valid, recurrence: "a".repeat(17) }))).toBe("BAD_REQUEST");
    expect(createTaskForUser).not.toHaveBeenCalled();
    await tasks().createTask({ ...valid, recurrence: "a".repeat(16) });
    expect(createTaskForUser).toHaveBeenCalledTimes(1);
  });
});

describe("breeds.createPhotoUpload", () => {
  const valid = { flockId: "f1", breedId: "b1", contentType: "image/jpeg", size: 1024 };

  beforeEach(() => createBreedPhotoUpload.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(breeds(null).createPhotoUpload(valid))).toBe("UNAUTHORIZED");
    expect(await code(breeds("clerk_unknown").createPhotoUpload(valid))).toBe("UNAUTHORIZED");
    expect(createBreedPhotoUpload).not.toHaveBeenCalled();
  });

  test("the service gets the session user, never one from the input", async () => {
    await breeds().createPhotoUpload({ ...valid, userId: "u2" } as never);
    expect(createBreedPhotoUpload.mock.calls[0]?.[1]).toBe("u1");
    expect(createBreedPhotoUpload.mock.calls[0]?.[0]).toEqual(valid);
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    expect(await code(breeds().createPhotoUpload({ ...valid, flockId: "" }))).toBe("BAD_REQUEST");
    expect(await code(breeds().createPhotoUpload({ ...valid, breedId: "" }))).toBe("BAD_REQUEST");
    expect(createBreedPhotoUpload).not.toHaveBeenCalled();
  });

  test("only uploadable image types pass", async () => {
    for (const contentType of ["image/heic", "text/plain"]) {
      expect(await code(breeds().createPhotoUpload({ ...valid, contentType }))).toBe("BAD_REQUEST");
    }
    expect(createBreedPhotoUpload).not.toHaveBeenCalled();
  });

  test("size is a whole number from 1 byte to 5 MB", async () => {
    for (const size of [0, 5242881, 1.5]) {
      expect(await code(breeds().createPhotoUpload({ ...valid, size }))).toBe("BAD_REQUEST");
    }
    expect(createBreedPhotoUpload).not.toHaveBeenCalled();
    await breeds().createPhotoUpload({ ...valid, size: 5242880 });
    expect(createBreedPhotoUpload).toHaveBeenCalledTimes(1);
  });

  test("breedId is optional for a breed that isn't saved yet", async () => {
    const { breedId: _omit, ...draft } = valid;
    await breeds().createPhotoUpload(draft);
    expect(createBreedPhotoUpload.mock.calls[0]?.[0]).toEqual(draft);
  });
});

describe("breeds.confirmPhotoUpload", () => {
  const valid = { flockId: "f1", breedId: "b1", path: "uploads/u1/flocks/f1/breeds/b1-abc.jpg" };

  beforeEach(() => confirmBreedPhotoUpload.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(breeds(null).confirmPhotoUpload(valid))).toBe("UNAUTHORIZED");
    expect(await code(breeds("clerk_unknown").confirmPhotoUpload(valid))).toBe("UNAUTHORIZED");
    expect(confirmBreedPhotoUpload).not.toHaveBeenCalled();
  });

  test("the service gets the session user, never one from the input", async () => {
    const result = await breeds().confirmPhotoUpload({ ...valid, userId: "u2" } as never);
    expect(confirmBreedPhotoUpload.mock.calls[0]?.[1]).toBe("u1");
    expect(confirmBreedPhotoUpload.mock.calls[0]?.[0]).toEqual(valid);
    expect(result).toEqual({ downloadUrl: "https://download" });
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    expect(await code(breeds().confirmPhotoUpload({ ...valid, flockId: "" }))).toBe("BAD_REQUEST");
    expect(await code(breeds().confirmPhotoUpload({ ...valid, breedId: "" }))).toBe("BAD_REQUEST");
    expect(await code(breeds().confirmPhotoUpload({ ...valid, path: "" }))).toBe("BAD_REQUEST");
    expect(await code(breeds().confirmPhotoUpload({ ...valid, path: "a".repeat(1025) }))).toBe("BAD_REQUEST");
    expect(confirmBreedPhotoUpload).not.toHaveBeenCalled();
  });

  test("breedId is optional for a breed that isn't saved yet", async () => {
    const { breedId: _omit, ...draft } = valid;
    await breeds().confirmPhotoUpload(draft);
    expect(confirmBreedPhotoUpload.mock.calls[0]?.[0]).toEqual(draft);
  });
});
