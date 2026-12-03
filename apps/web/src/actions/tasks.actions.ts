"use server";

import * as tasksService from "../services/tasks.service";
import { assertFlockOwner } from "../services/flocks.service";
import { assertTaskOwner } from "../services/ownership.service";
import { revalidatePath } from "next/cache";
import { requireUserId } from "./require-user";

export async function createNewTask(input: {
  title: string;
  description: string;
  dueDate: Date;
  recurrence: string;
  flockId: string;
  /** Ignored: the task always belongs to the signed-in user. */
  userId?: string;
}) {
  const userId = await requireUserId();
  await assertFlockOwner(input.flockId, userId);
  const result = await tasksService.createTask({
    title: input.title,
    description: input.description,
    dueDate: input.dueDate,
    recurrence: input.recurrence,
    flockId: input.flockId,
    userId,
  });
  if (!result) {
    throw new Error("Could not create task.");
  }
  revalidatePath(`/app/tasks`);
  return result;
}

export async function deleteTask(input: { taskId: string }) {
  const userId = await requireUserId();
  await assertTaskOwner(input.taskId, userId);
  const result = await tasksService.deleteTask(input.taskId);
  revalidatePath(`/app/tasks`);
  return result;
}

export async function updateTask(input: {
  id: string;
  title: string;
  description: string;
  dueDate: Date;
  recurrence: string;
  status: string;
  completed: boolean;
}) {
  const userId = await requireUserId();
  await assertTaskOwner(input.id, userId);
  // Pick fields explicitly so a caller can't move the task (flockId/userId).
  const result = await tasksService.updateTask({
    id: input.id,
    title: input.title,
    description: input.description,
    dueDate: input.dueDate,
    recurrence: input.recurrence,
    status: input.status,
    completed: input.completed,
  });
  if (!result) {
    throw new Error("Could not update task.");
  }
  revalidatePath(`/app/tasks`);
  return result;
}

export async function markTaskAsComplete(input: {
  taskId: string;
  recurrence: string;
}) {
  const userId = await requireUserId();
  await assertTaskOwner(input.taskId, userId);
  const result = await tasksService.markTaskAsComplete(input.taskId, input.recurrence);
  revalidatePath(`/app/tasks`);
  return result;
}
