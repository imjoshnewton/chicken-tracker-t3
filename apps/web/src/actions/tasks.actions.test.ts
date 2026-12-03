import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

let sessionUser: { id?: string } | null = { id: "u1" };
const flockOwners: Record<string, string> = { f1: "u1", f2: "u2" };
const taskOwners: Record<string, string> = { t1: "u1", t2: "u2" };

mock.module("@lib/auth", () => ({ currentUsr: async () => sessionUser }));
mock.module("next/cache", () => ({ revalidatePath: () => undefined }));

const assertFlockOwner = mock(async (flockId: string, userId: string) => {
  if (flockOwners[flockId] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
});
mock.module("../services/flocks.service", () => ({ assertFlockOwner }));

const assertTaskOwner = mock(async (taskId: string, userId: string) => {
  if (taskOwners[taskId] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
});
mock.module("../services/ownership.service", () => ({ assertTaskOwner }));

const createTask = mock(async (data: Record<string, unknown>) => ({ id: "new", ...data }));
const updateTask = mock(async (data: Record<string, unknown>) => ({ ...data }));
const deleteTask = mock(async (taskId: string) => ({ id: taskId, title: "Task" }));
const markTaskAsComplete = mock(async (taskId: string, _r: string) => ({ id: taskId }));
mock.module("../services/tasks.service", () => ({
  createTask,
  updateTask,
  deleteTask,
  markTaskAsComplete,
}));

const actions = await import("./tasks.actions");

const dueDate = new Date(2026, 0, 1);
const newTask = { title: "Water", description: "", dueDate, recurrence: "", flockId: "f1" };
const editTask = {
  id: "t1",
  title: "Water",
  description: "",
  dueDate,
  recurrence: "",
  status: "",
  completed: false,
};

const all = [assertFlockOwner, assertTaskOwner, createTask, updateTask, deleteTask, markTaskAsComplete];

beforeEach(() => {
  sessionUser = { id: "u1" };
  for (const m of all) m.mockClear();
});

describe("signed out", () => {
  test("every task action is Unauthorized and writes nothing", async () => {
    sessionUser = null;
    await expect(actions.createNewTask(newTask)).rejects.toThrow("Unauthorized");
    await expect(actions.updateTask(editTask)).rejects.toThrow("Unauthorized");
    await expect(actions.deleteTask({ taskId: "t1" })).rejects.toThrow("Unauthorized");
    await expect(actions.markTaskAsComplete({ taskId: "t1", recurrence: "" })).rejects.toThrow(
      "Unauthorized",
    );
    for (const m of [createTask, updateTask, deleteTask, markTaskAsComplete]) {
      expect(m).not.toHaveBeenCalled();
    }
  });
});

describe("createNewTask", () => {
  test("into another user's flock is NOT_FOUND", async () => {
    await expect(actions.createNewTask({ ...newTask, flockId: "f2" })).rejects.toBeInstanceOf(
      TRPCError,
    );
    expect(createTask).not.toHaveBeenCalled();
  });

  test("ignores a client userId and uses the session user", async () => {
    await actions.createNewTask({ ...newTask, userId: "u2" });
    expect(createTask.mock.calls[0]?.[0]).toEqual({ ...newTask, userId: "u1" });
  });
});

describe("updateTask", () => {
  test("another user's task is NOT_FOUND and not updated", async () => {
    await expect(actions.updateTask({ ...editTask, id: "t2" })).rejects.toBeInstanceOf(TRPCError);
    expect(updateTask).not.toHaveBeenCalled();
  });

  test("flockId/userId from the client are dropped", async () => {
    await actions.updateTask({ ...editTask, flockId: "f2", userId: "u2" } as never);
    expect(updateTask.mock.calls[0]?.[0]).toEqual(editTask);
  });
});

describe("deleteTask", () => {
  test("another user's task is NOT_FOUND and not deleted", async () => {
    await expect(actions.deleteTask({ taskId: "t2" })).rejects.toBeInstanceOf(TRPCError);
    expect(deleteTask).not.toHaveBeenCalled();
  });

  test("the owner deletes their task", async () => {
    expect(await actions.deleteTask({ taskId: "t1" })).toMatchObject({ id: "t1", title: "Task" });
  });
});

describe("markTaskAsComplete", () => {
  test("another user's task is NOT_FOUND and not completed", async () => {
    await expect(
      actions.markTaskAsComplete({ taskId: "t2", recurrence: "" }),
    ).rejects.toBeInstanceOf(TRPCError);
    expect(markTaskAsComplete).not.toHaveBeenCalled();
  });

  test("the owner completes their task", async () => {
    await actions.markTaskAsComplete({ taskId: "t1", recurrence: "daily" });
    expect(markTaskAsComplete.mock.calls[0]).toEqual(["t1", "daily"]);
  });
});
