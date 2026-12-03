import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

let sessionUser: { id?: string; clerkId?: string | null } | null = { id: "u1", clerkId: "clerk_u1" };
const flockOwners: Record<string, string> = { f1: "u1", f2: "u2" };
const taskOwners: Record<string, string> = { t1: "u1", t2: "u2" };

mock.module("@lib/auth", () => ({ currentUsr: async () => sessionUser }));
mock.module("next/cache", () => ({ revalidatePath: () => undefined }));

const assertFlockOwner = mock(async (flockId: string, userId: string) => {
  if (flockOwners[flockId] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
});
mock.module("../services/flocks.service", () => ({ assertFlockOwner }));

// The services assert task ownership themselves (NOT_FOUND for another user's task).
const own = (taskId: string, userId: string) => {
  if (taskOwners[taskId] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
};
const createTaskForUser = mock(async (data: Record<string, unknown>, userId: string) => {
  if (flockOwners[data.flockId as string] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
  return { id: "new", ...data, userId };
});
const updateTask = mock(async (data: Record<string, unknown>, userId: string) => {
  own(data.id as string, userId);
  return { ...data };
});
const deleteTask = mock(async (taskId: string, userId: string) => {
  own(taskId, userId);
  return { id: taskId, title: "Task" };
});
const markTaskAsComplete = mock(async (taskId: string, _r: string, userId: string) => {
  own(taskId, userId);
  return { id: taskId };
});
mock.module("../services/tasks.service", () => ({
  createTaskForUser,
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

const all = [assertFlockOwner, createTaskForUser, updateTask, deleteTask, markTaskAsComplete];

beforeEach(() => {
  sessionUser = { id: "u1", clerkId: "clerk_u1" };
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
    for (const m of [createTaskForUser, updateTask, deleteTask, markTaskAsComplete]) {
      expect(m).not.toHaveBeenCalled();
    }
  });
});

describe("createNewTask", () => {
  test("into another user's flock is NOT_FOUND", async () => {
    await expect(actions.createNewTask({ ...newTask, flockId: "f2" })).rejects.toBeInstanceOf(
      TRPCError,
    );
    expect(createTaskForUser.mock.calls[0]?.[1]).toBe("u1");
  });

  test("ignores a client userId and uses the session user", async () => {
    await actions.createNewTask({ ...newTask, userId: "u2" });
    expect(createTaskForUser.mock.calls[0]).toEqual([newTask, "u1"]);
  });
});

describe("updateTask", () => {
  test("the service's NOT_FOUND for another user's task propagates", async () => {
    await expect(actions.updateTask({ ...editTask, id: "t2" })).rejects.toBeInstanceOf(TRPCError);
    expect(updateTask.mock.calls[0]?.[1]).toBe("u1");
  });

  test("flockId/userId from the client are dropped; the session user is passed", async () => {
    await actions.updateTask({ ...editTask, flockId: "f2", userId: "u2" } as never);
    expect(updateTask.mock.calls[0]).toEqual([editTask, "u1"]);
  });
});

describe("deleteTask", () => {
  test("the service's NOT_FOUND for another user's task propagates", async () => {
    await expect(actions.deleteTask({ taskId: "t2" })).rejects.toBeInstanceOf(TRPCError);
    expect(deleteTask.mock.calls[0]).toEqual(["t2", "u1"]);
  });

  test("the owner deletes their task", async () => {
    expect(await actions.deleteTask({ taskId: "t1" })).toMatchObject({ id: "t1", title: "Task" });
    expect(deleteTask.mock.calls[0]).toEqual(["t1", "u1"]);
  });
});

describe("markTaskAsComplete", () => {
  test("the service's NOT_FOUND for another user's task propagates", async () => {
    await expect(
      actions.markTaskAsComplete({ taskId: "t2", recurrence: "" }),
    ).rejects.toBeInstanceOf(TRPCError);
    expect(markTaskAsComplete.mock.calls[0]).toEqual(["t2", "", "u1"]);
  });

  test("the owner completes their task", async () => {
    await actions.markTaskAsComplete({ taskId: "t1", recurrence: "daily" });
    expect(markTaskAsComplete.mock.calls[0]).toEqual(["t1", "daily", "u1"]);
  });
});
