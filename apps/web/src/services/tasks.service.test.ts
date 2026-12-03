import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

// u1 owns f1; any other flock is another user's (or missing).
const assertFlockOwner = mock(async (flockId: string, userId: string) => {
  if (userId !== "u1" || flockId !== "f1") throw new TRPCError({ code: "NOT_FOUND" });
});
// Stored flock of each task.
let taskFlocks: Record<string, string> = {};
const storedTask = {
  id: "t1",
  title: "Clean coop",
  description: "",
  dueDate: "2026-12-03 00:00:00.000",
  recurrence: "",
  flockId: "f1",
  userId: "u1",
};
const getTaskFlockId = mock(async (_db: unknown, taskId: string) => taskFlocks[taskId] ?? null);
const getTaskById = mock(async (_db: unknown, _taskId: string) => storedTask);
const markTaskComplete = mock(async (_tx: unknown, _taskId: string) => [storedTask]);
const updateTask = mock(async (_tx: unknown, _taskId: string, _data: unknown) => [storedTask]);
const deleteTask = mock(async (_tx: unknown, _taskId: string) => undefined);
const createTask = mock(async (..._args: unknown[]) => [storedTask]);
const withTransaction = mock(async (fn: (tx: unknown) => Promise<unknown>) => fn({}));

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({ withTransaction }));
mock.module("../data/tasks.repository", () => ({
  getTaskFlockId,
  getTaskById,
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

const writes = () => [markTaskComplete, updateTask, deleteTask, createTask];

beforeEach(() => {
  taskFlocks = { t1: "f1", t9: "f9" };
  for (const m of [assertFlockOwner, getTaskFlockId, getTaskById, withTransaction, ...writes()]) {
    m.mockClear();
  }
});

function expectNoWrites() {
  for (const m of writes()) expect(m).not.toHaveBeenCalled();
  expect(withTransaction).not.toHaveBeenCalled();
}

describe("assertTaskOwner", () => {
  test("a missing task is NOT_FOUND without an owner check", async () => {
    await notFound(tasksService.assertTaskOwner("missing", "u1"));
    expect(assertFlockOwner).not.toHaveBeenCalled();
  });

  test("checks the task's stored flock", async () => {
    await notFound(tasksService.assertTaskOwner("t9", "u1"));
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f9", "u1"]);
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
  test("markTaskAsComplete writes once", async () => {
    const result = await tasksService.markTaskAsComplete("t1", "", "u1");
    expect(markTaskComplete).toHaveBeenCalledTimes(1);
    expect(markTaskComplete.mock.calls[0]?.[1]).toBe("t1");
    expect(createTask).not.toHaveBeenCalled();
    expect(result.id).toBe("t1");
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
