import * as tasksRepo from "../data/tasks.repository";
import { db } from "@lib/db";
import type { DBOrTx } from "@lib/db/types";
import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";
import { nextDueAfter, normalizeRecurrence, utcTimestamp } from "@flocknerd/shared";
import { withUserWriteLock } from "../data/user-lock";
import { assertFlockOwner } from "./flocks.service";

type NewTask = {
  title: string;
  description: string;
  dueDate: Date;
  recurrence: string;
  flockId: string;
  userId: string;
};

/**
 * The shared body of both public creates: checks the flock is the user's, then inserts, all on the caller's
 * locked transaction. It takes no lock of its own, so a public write never waits on a lock it already holds.
 */
async function createTaskInTx(tx: DBOrTx, data: NewTask) {
  await assertFlockOwner(data.flockId, data.userId, tx);
  const result = await tasksRepo.createTask(tx, {
    ...data,
    id: createId(),
    dueDate: utcTimestamp(data.dueDate),
    recurrence: normalizeRecurrence(data.recurrence),
  });
  return result[0];
}

/** Creates a chore in `data.userId`'s own flock (NOT_FOUND otherwise), under that user's write lock. */
export const createTask = async (data: NewTask) => {
  return withUserWriteLock(db, data.userId, (tx) => createTaskInTx(tx, data));
};

/**
 * Creates a chore in the caller's own flock, under the caller's write lock (FORBIDDEN once the account is being
 * deleted). Another user's flock is NOT_FOUND; the owner is always the caller.
 */
export const createTaskForUser = async (
  input: { flockId: string; title: string; description: string; dueDate: Date; recurrence: string },
  userId: string,
) => {
  return withUserWriteLock(db, userId, async (tx) => {
    const result = await createTaskInTx(tx, { ...input, userId });
    if (!result) {
      throw new Error("Could not create task.");
    }
    return result;
  });
};

/**
 * A missing task and a task in another user's flock are both NOT_FOUND. Writes run it on their locked
 * transaction; a NOT_FOUND is never retried.
 */
export const assertTaskOwner = async (taskId: string, userId: string, dbOrTx: DBOrTx = db): Promise<void> => {
  const flockId = await tasksRepo.getTaskFlockId(dbOrTx, taskId);
  if (!flockId) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  await assertFlockOwner(flockId, userId, dbOrTx);
};

export const deleteTask = async (taskId: string, userId: string) => {
  return withUserWriteLock(db, userId, async (tx) => {
    await assertTaskOwner(taskId, userId, tx);
    const task = await tasksRepo.getTaskById(tx, taskId);
    if (!task) throw new Error("Could not find task.");
    await tasksRepo.deleteTask(tx, taskId);
    return task;
  });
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
  return withUserWriteLock(db, userId, async (tx) => {
    await assertTaskOwner(data.id, userId, tx);
    const result = await tasksRepo.updateTask(tx, data.id, {
      title: data.title,
      description: data.description,
      dueDate: utcTimestamp(data.dueDate),
      recurrence: normalizeRecurrence(data.recurrence),
      status: data.status,
    });
    return result[0];
  });
};

/**
 * Completes the chore once. Only the call that moves it from open to completed creates the
 * next occurrence, in the same transaction (under the user's write lock), so a repeated or concurrent completion makes at
 * most one successor and a failed successor insert leaves the chore open.
 * The recurrence comes from the stored row; the client's `_recurrence` is ignored.
 */
export const markTaskAsComplete = async (
  taskId: string,
  _recurrence: string,
  userId: string,
) => {
  return withUserWriteLock(db, userId, async (tx) => {
    await assertTaskOwner(taskId, userId, tx);
    const won = await tasksRepo.completeTaskIfOpen(tx, taskId);
    if (!won) return tasksRepo.getTaskById(tx, taskId);

    const recurrence = normalizeRecurrence(won.recurrence);
    if (recurrence) {
      await tasksRepo.createTask(tx, {
        id: createId(),
        title: won.title,
        description: won.description,
        dueDate: nextDueAfter(won.dueDate, recurrence, new Date()),
        recurrence,
        flockId: won.flockId,
        userId: won.userId,
      });
    }
    return won;
  });
};
