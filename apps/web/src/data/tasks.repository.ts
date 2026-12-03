import { task } from "@lib/db/schema-postgres";
import { and, eq } from "drizzle-orm";
import type { DBOrTx } from "@lib/db/types";
import { utcTimestamp } from "@lib/date-input";

/**
 * Create a new task and return the inserted record.
 */
export const createTask = async (
  dbOrTx: DBOrTx,
  data: {
    id: string;
    title: string;
    description: string;
    dueDate: string;
    recurrence: string;
    flockId: string;
    userId: string;
  },
) => {
  return dbOrTx.insert(task).values([data]).returning();
};

/**
 * Get a single task by its ID.
 */
export const getTaskById = async (dbOrTx: DBOrTx, taskId: string) => {
  const [result] = await dbOrTx.select().from(task).where(eq(task.id, taskId));
  return result;
};

/**
 * The flock a task belongs to, or null when there is no such task.
 */
export const getTaskFlockId = async (
  dbOrTx: DBOrTx,
  taskId: string,
): Promise<string | null> => {
  const [row] = await dbOrTx
    .select({ flockId: task.flockId })
    .from(task)
    .where(eq(task.id, taskId));
  return row?.flockId ?? null;
};

/**
 * Delete a task by its ID.
 */
export const deleteTask = async (dbOrTx: DBOrTx, taskId: string) => {
  return dbOrTx.delete(task).where(eq(task.id, taskId));
};

/**
 * Update a task's editable fields by its ID and return the updated record.
 * Never writes `completed` / `completedAt`: an edit must not reopen (or close) a chore.
 */
export const updateTask = async (
  dbOrTx: DBOrTx,
  taskId: string,
  data: {
    title: string;
    description: string;
    dueDate: string;
    recurrence: string;
    status: string;
  },
) => {
  return dbOrTx
    .update(task)
    .set({
      title: data.title,
      description: data.description,
      dueDate: data.dueDate,
      recurrence: data.recurrence,
      status: data.status,
    })
    .where(eq(task.id, taskId))
    .returning();
};

/**
 * Mark a task as completed by its ID and return the updated record.
 */
export const markTaskComplete = async (dbOrTx: DBOrTx, taskId: string) => {
  return dbOrTx
    .update(task)
    .set({ completed: true, completedAt: utcTimestamp(new Date()) })
    .where(eq(task.id, taskId))
    .returning();
};

/**
 * Complete the task only if it is still open. Returns the completed row when this call made
 * the transition, or undefined when the task was already completed (or does not exist).
 */
export const completeTaskIfOpen = async (dbOrTx: DBOrTx, taskId: string) => {
  const [row] = await dbOrTx
    .update(task)
    .set({ completed: true, completedAt: utcTimestamp(new Date()) })
    .where(and(eq(task.id, taskId), eq(task.completed, false)))
    .returning();
  return row;
};

/**
 * Get all tasks belonging to a given flock.
 */
export const getTasksByFlockId = async (dbOrTx: DBOrTx, flockId: string) => {
  return dbOrTx.select().from(task).where(eq(task.flockId, flockId));
};
