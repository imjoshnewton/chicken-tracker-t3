import * as tasksRepo from "../data/tasks.repository";
import { db } from "@lib/db";
import { runTransaction, withTransaction } from "@lib/db/utils";
import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";
import { nextDueTimestamp, normalizeRecurrence, utcTimestamp } from "@flocknerd/shared";
import { assertFlockOwner } from "./flocks.service";

export const createTask = async (data: {
  title: string;
  description: string;
  dueDate: Date;
  recurrence: string;
  flockId: string;
  userId: string;
}) => {
  return withTransaction(async (tx) => {
    const id = createId();
    const result = await tasksRepo.createTask(tx, {
      ...data,
      id,
      dueDate: utcTimestamp(data.dueDate),
      recurrence: normalizeRecurrence(data.recurrence),
    });
    return result[0];
  }, { maxRetries: 3, operation: "Create task" });
};

/**
 * Creates a chore in the caller's own flock. Ownership is checked before the transaction so
 * a NOT_FOUND is never retried; the owner is always the caller.
 */
export const createTaskForUser = async (
  input: { flockId: string; title: string; description: string; dueDate: Date; recurrence: string },
  userId: string,
) => {
  await assertFlockOwner(input.flockId, userId);
  const result = await createTask({ ...input, userId });
  if (!result) {
    throw new Error("Could not create task.");
  }
  return result;
};

/**
 * A missing task and a task in another user's flock are both NOT_FOUND.
 * Callers run it before their transaction so a NOT_FOUND is never retried.
 */
export const assertTaskOwner = async (taskId: string, userId: string): Promise<void> => {
  const flockId = await tasksRepo.getTaskFlockId(db, taskId);
  if (!flockId) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  await assertFlockOwner(flockId, userId);
};

export const deleteTask = async (taskId: string, userId: string) => {
  await assertTaskOwner(taskId, userId);
  return withTransaction(async (tx) => {
    const task = await tasksRepo.getTaskById(tx, taskId);
    if (!task) throw new Error("Could not find task.");
    await tasksRepo.deleteTask(tx, taskId);
    return task;
  }, { maxRetries: 2, operation: "Delete task" });
};

/**
 * Edits the chore's own fields. `completed` is accepted for older clients but ignored:
 * an edit never reopens (or completes) a chore, even one racing a completion.
 */
export const updateTask = async (data: {
  id: string;
  title: string;
  description: string;
  dueDate: Date;
  recurrence: string;
  status: string;
  completed?: boolean;
}, userId: string) => {
  await assertTaskOwner(data.id, userId);
  return withTransaction(async (tx) => {
    const result = await tasksRepo.updateTask(tx, data.id, {
      title: data.title,
      description: data.description,
      dueDate: utcTimestamp(data.dueDate),
      recurrence: normalizeRecurrence(data.recurrence),
      status: data.status,
    });
    return result[0];
  }, { maxRetries: 2, operation: "Update task" });
};

/**
 * Completes the chore once. Only the call that moves it from open to completed creates the
 * next occurrence, in the same transaction, so a repeated or concurrent completion makes at
 * most one successor and a failed successor insert leaves the chore open.
 * The recurrence comes from the stored row; the client's `_recurrence` is ignored.
 */
export const markTaskAsComplete = async (
  taskId: string,
  _recurrence: string,
  userId: string,
) => {
  await assertTaskOwner(taskId, userId);
  return runTransaction(async (tx) => {
    const won = await tasksRepo.completeTaskIfOpen(tx, taskId);
    if (!won) return tasksRepo.getTaskById(tx, taskId);

    const recurrence = normalizeRecurrence(won.recurrence);
    if (recurrence) {
      await tasksRepo.createTask(tx, {
        id: createId(),
        title: won.title,
        description: won.description,
        dueDate: nextDueTimestamp(won.dueDate, recurrence),
        recurrence,
        flockId: won.flockId,
        userId: won.userId,
      });
    }
    return won;
  });
};
