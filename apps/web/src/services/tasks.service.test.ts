import { afterEach, beforeEach, describe, expect, mock, setSystemTime, test } from "bun:test";
import { TRPCError } from "@trpc/server";

// u1 owns f1; any other flock is another user's (or missing).
const assertFlockOwner = mock(async (flockId: string, userId: string, _dbOrTx?: unknown) => {
  if (userId !== "u1" || flockId !== "f1") throw new TRPCError({ code: "NOT_FOUND" });
});
// Stored flock of each task.
let taskFlocks: Record<string, string> = {};
const baseTask = {
  id: "t1",
  title: "Clean coop",
  description: "",
  dueDate: "2026-12-03 00:00:00.000",
  recurrence: "",
  status: "Incomplete",
  flockId: "f1",
  userId: "u1",
  completed: false,
  completedAt: null as string | null,
};
type Row = typeof baseTask;
// The row as stored before completion.
let stored: Row = { ...baseTask };
const completedRow = (): Row => ({ ...stored, completed: true, completedAt: "2026-12-03 08:00:00.000" });

// The transaction handle the mocked runTransaction passes to its callback.
const fakeTx = { tx: true };

const getTaskFlockId = mock(async (_db: unknown, taskId: string) => taskFlocks[taskId] ?? null);
const getTaskById = mock(async (_db: unknown, _taskId: string): Promise<Row | undefined> => completedRow());
const completeTaskIfOpen = mock(async (_tx: unknown, _taskId: string): Promise<Row | undefined> => completedRow());
const markTaskComplete = mock(async (_tx: unknown, _taskId: string) => [completedRow()]);
const updateTask = mock(async (_tx: unknown, _taskId: string, _data: Record<string, unknown>) => [stored]);
const deleteTask = mock(async (_tx: unknown, _taskId: string) => undefined);
const createTask = mock(async (_tx: unknown, data: Record<string, unknown>) => [data]);
const withTransaction = mock(async (fn: (tx: unknown) => Promise<unknown>) => fn(fakeTx));
const runTransaction = mock(async (fn: (tx: unknown) => Promise<unknown>) => fn(fakeTx));

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({ withTransaction, runTransaction }));
// The user lock as a recorder: it runs the callback on `fakeTx`, or refuses with `lockError`.
let lockError: unknown = null;
const withUserWriteLock = mock(async (_db: unknown, _userId: string, fn: (tx: unknown) => Promise<unknown>) => {
  if (lockError) throw lockError;
  return fn(fakeTx);
});
mock.module("../data/user-lock", () => ({ withUserWriteLock }));
const forbidden = () => new TRPCError({ code: "FORBIDDEN", message: "ACCOUNT_DELETION_PENDING" });
mock.module("../data/tasks.repository", () => ({
  getTaskFlockId,
  getTaskById,
  completeTaskIfOpen,
  markTaskComplete,
  updateTask,
  deleteTask,
  createTask,
}));
mock.module("../data/flocks.repository", () => ({}));
mock.module("./flocks.service", () => ({ assertFlockOwner }));

const tasksService = await import("./tasks.service");

async function notFound(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  expect((error as TRPCError).code).toBe("NOT_FOUND");
}

const edit = (id: string) => ({
  id,
  title: "Clean coop",
  description: "",
  dueDate: new Date(2026, 11, 3),
  recurrence: "",
  status: "Incomplete",
  completed: false,
});

const writes = () => [completeTaskIfOpen, markTaskComplete, updateTask, deleteTask, createTask];

beforeEach(() => {
  taskFlocks = { t1: "f1", t9: "f9" };
  stored = { ...baseTask };
  completeTaskIfOpen.mockImplementation(async () => completedRow());
  createTask.mockImplementation(async (_tx: unknown, data: Record<string, unknown>) => [data]);
  lockError = null;
  for (const m of [
    withUserWriteLock,
    assertFlockOwner,
    getTaskFlockId,
    getTaskById,
    withTransaction,
    runTransaction,
    ...writes(),
  ]) {
    m.mockClear();
  }
});

function expectNoWrites() {
  for (const m of writes()) expect(m).not.toHaveBeenCalled();
}

describe("assertTaskOwner", () => {
  test("a missing task is NOT_FOUND without an owner check", async () => {
    await notFound(tasksService.assertTaskOwner("missing", "u1"));
    expect(assertFlockOwner).not.toHaveBeenCalled();
  });

  test("checks the task's stored flock", async () => {
    await notFound(tasksService.assertTaskOwner("t9", "u1"));
    expect(assertFlockOwner.mock.calls[0]?.slice(0, 2)).toEqual(["f9", "u1"]);
    await expect(tasksService.assertTaskOwner("t1", "u1")).resolves.toBeUndefined();
  });
});

describe.each([
  ["a missing task", "missing"],
  ["another user's task", "t9"],
])("%s", (_label, taskId) => {
  test("markTaskAsComplete is NOT_FOUND and writes nothing", async () => {
    await notFound(tasksService.markTaskAsComplete(taskId, "daily", "u1"));
    expectNoWrites();
  });

  test("updateTask is NOT_FOUND and writes nothing", async () => {
    await notFound(tasksService.updateTask(edit(taskId), "u1"));
    expectNoWrites();
  });

  test("deleteTask is NOT_FOUND and writes nothing", async () => {
    await notFound(tasksService.deleteTask(taskId, "u1"));
    expectNoWrites();
  });
});

describe("the owner's task", () => {
  test("markTaskAsComplete completes once, conditionally, in one transaction", async () => {
    const result = await tasksService.markTaskAsComplete("t1", "", "u1");
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
    expect(completeTaskIfOpen).toHaveBeenCalledTimes(1);
    expect(completeTaskIfOpen.mock.calls[0]).toEqual([fakeTx, "t1"]);
    expect(markTaskComplete).not.toHaveBeenCalled();
    expect(createTask).not.toHaveBeenCalled();
    expect(result?.id).toBe("t1");
  });

  test("updateTask writes once", async () => {
    await tasksService.updateTask(edit("t1"), "u1");
    expect(updateTask).toHaveBeenCalledTimes(1);
    expect(updateTask.mock.calls[0]?.[1]).toBe("t1");
  });

  test("deleteTask writes once", async () => {
    await tasksService.deleteTask("t1", "u1");
    expect(deleteTask).toHaveBeenCalledTimes(1);
    expect(deleteTask.mock.calls[0]?.[1]).toBe("t1");
  });
});

describe("markTaskAsComplete recurrence comes from the stored row", () => {
  test('stored "never" with client "daily" creates no successor', async () => {
    stored = { ...baseTask, recurrence: "never" };
    await tasksService.markTaskAsComplete("t1", "daily", "u1");
    expect(createTask).not.toHaveBeenCalled();
  });

  test('stored "" creates no successor', async () => {
    stored = { ...baseTask, recurrence: "" };
    await tasksService.markTaskAsComplete("t1", "daily", "u1");
    expect(createTask).not.toHaveBeenCalled();
  });

  // Completion time is pinned: the successor is the first scheduled time after it.
  beforeEach(() => setSystemTime(new Date("2026-12-03T06:00:00.000Z")));
  afterEach(() => setSystemTime());

  test('stored "yearly" creates one successor a year later on the same tx', async () => {
    stored = { ...baseTask, recurrence: "yearly", dueDate: "2026-12-03 07:00:00.000" };
    await tasksService.markTaskAsComplete("t1", "", "u1");
    expect(createTask).toHaveBeenCalledTimes(1);
    const [tx, data] = createTask.mock.calls[0]!;
    expect(tx).toBe(fakeTx);
    expect(data).toMatchObject({
      title: "Clean coop",
      description: "",
      flockId: "f1",
      userId: "u1",
      dueDate: "2027-12-03 07:00:00.000",
      recurrence: "yearly",
    });
    expect(typeof data.id).toBe("string");
    expect(data.id).not.toBe("t1");
  });

  test('stored "daily" with client "" creates one successor', async () => {
    stored = { ...baseTask, recurrence: "daily", dueDate: "2026-12-03 07:00:00.000" };
    await tasksService.markTaskAsComplete("t1", "", "u1");
    expect(createTask).toHaveBeenCalledTimes(1);
    expect(createTask.mock.calls[0]?.[1]).toMatchObject({
      dueDate: "2026-12-04 07:00:00.000",
      recurrence: "daily",
    });
  });

  test("an overdue recurring chore's successor is its first scheduled time after now, not another overdue one", async () => {
    setSystemTime(new Date("2026-12-04T03:55:00.000Z"));
    stored = { ...baseTask, recurrence: "daily", dueDate: "2022-08-16 15:05:25.849" };
    await tasksService.markTaskAsComplete("t1", "daily", "u1");
    expect(createTask.mock.calls[0]?.[1]).toMatchObject({ dueDate: "2026-12-04 15:05:25.849", recurrence: "daily" });
  });
});

describe("markTaskAsComplete is idempotent", () => {
  test("an already-completed task (or a lost race) creates nothing and returns the stored row", async () => {
    stored = { ...baseTask, recurrence: "daily" };
    completeTaskIfOpen.mockImplementation(async () => undefined);
    const result = await tasksService.markTaskAsComplete("t1", "daily", "u1");
    expect(createTask).not.toHaveBeenCalled();
    expect(getTaskById).toHaveBeenCalledTimes(1);
    expect(getTaskById.mock.calls[0]).toEqual([fakeTx, "t1"]);
    expect(result).toMatchObject({ id: "t1", completed: true });
  });

  test("two concurrent completions where only the first wins create exactly one successor", async () => {
    stored = { ...baseTask, recurrence: "weekly" };
    let calls = 0;
    completeTaskIfOpen.mockImplementation(async () => (++calls === 1 ? completedRow() : undefined));
    await Promise.all([
      tasksService.markTaskAsComplete("t1", "weekly", "u1"),
      tasksService.markTaskAsComplete("t1", "weekly", "u1"),
    ]);
    expect(completeTaskIfOpen).toHaveBeenCalledTimes(2);
    expect(createTask).toHaveBeenCalledTimes(1);
  });

  test("a failing successor insert rejects the transaction callback", async () => {
    stored = { ...baseTask, recurrence: "daily" };
    createTask.mockImplementation(async () => {
      throw new Error("insert failed");
    });
    await expect(tasksService.markTaskAsComplete("t1", "", "u1")).rejects.toThrow("insert failed");
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
  });
});

describe("createTaskForUser", () => {
  const input = {
    title: "Water",
    description: "",
    dueDate: new Date(Date.UTC(2026, 11, 3, 15, 0)),
    recurrence: "never",
    flockId: "f1",
  };

  test("another user's flock is NOT_FOUND and nothing is written", async () => {
    await notFound(tasksService.createTaskForUser({ ...input, flockId: "f9" }, "u1"));
    await notFound(tasksService.createTaskForUser(input, "u2"));
    expectNoWrites();
  });

  test("the row belongs to the caller", async () => {
    const row = await tasksService.createTaskForUser(input, "u1");
    expect(createTask.mock.calls[0]?.[1]).toMatchObject({ userId: "u1", flockId: "f1" });
    expect(row).toMatchObject({ userId: "u1" });
  });

  test('stores "never" as ""', async () => {
    await tasksService.createTaskForUser(input, "u1");
    expect(createTask.mock.calls[0]?.[1]).toMatchObject({ recurrence: "" });
  });

  test("stores the due date as a UTC timestamp", async () => {
    await tasksService.createTaskForUser(input, "u1");
    expect(createTask.mock.calls[0]?.[1]).toMatchObject({ dueDate: "2026-12-03 15:00:00.000" });
  });

  test("throws when nothing is created", async () => {
    createTask.mockImplementation(async () => []);
    await expect(tasksService.createTaskForUser(input, "u1")).rejects.toThrow("Could not create task.");
  });
});

describe("updateTask never writes completion fields", () => {
  test("completed: false in the input is not passed to the repository and creates nothing", async () => {
    await tasksService.updateTask({ ...edit("t1"), recurrence: "never", completed: false }, "u1");
    expect(updateTask).toHaveBeenCalledTimes(1);
    const payload = updateTask.mock.calls[0]![2];
    expect(Object.keys(payload)).not.toContain("completed");
    expect(Object.keys(payload)).not.toContain("completedAt");
    expect(payload.recurrence).toBe("");
    expect(createTask).not.toHaveBeenCalled();
    expect(completeTaskIfOpen).not.toHaveBeenCalled();
  });
});

describe("the user's write lock", () => {
  const input = {
    title: "Water",
    description: "",
    dueDate: new Date(Date.UTC(2026, 11, 3, 15, 0)),
    recurrence: "never",
    flockId: "f1",
  };

  test("createTaskForUser takes the lock once; the check and the insert run on its transaction", async () => {
    await tasksService.createTaskForUser(input, "u1");
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1", fakeTx]);
    expect(createTask.mock.calls[0]?.[0]).toBe(fakeTx);
    expect(withTransaction).not.toHaveBeenCalled();
    expect(runTransaction).not.toHaveBeenCalled();
  });

  test("createTask takes the lock once, as the row's user", async () => {
    await tasksService.createTask({ ...input, userId: "u1" });
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(createTask.mock.calls[0]?.[0]).toBe(fakeTx);
  });

  test.each([
    ["updateTask", () => tasksService.updateTask(edit("t1"), "u1"), updateTask],
    ["deleteTask", () => tasksService.deleteTask("t1", "u1"), deleteTask],
    ["markTaskAsComplete", () => tasksService.markTaskAsComplete("t1", "", "u1"), completeTaskIfOpen],
  ] as const)("%s: the ownership check and the write run on the owner's lock", async (_name, run, write) => {
    await run();
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(getTaskFlockId.mock.calls[0]?.[0]).toBe(fakeTx);
    expect(assertFlockOwner.mock.calls[0]?.[2]).toBe(fakeTx);
    expect((write as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0]).toBe(fakeTx);
  });

  test("a refused lock is FORBIDDEN and nothing is written", async () => {
    lockError = forbidden();
    for (const run of [
      () => tasksService.createTaskForUser(input, "u1"),
      () => tasksService.updateTask(edit("t1"), "u1"),
      () => tasksService.deleteTask("t1", "u1"),
      () => tasksService.markTaskAsComplete("t1", "", "u1"),
    ]) {
      await expect(run()).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expectNoWrites();
  });
});
