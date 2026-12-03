import { z } from "zod";
import { TASK_TEXT_MAX } from "@flocknerd/shared";
import { router, protectedProcedure } from "../trpc";
import * as tasksService from "../../../services/tasks.service";

export const tasksRouter = router({
  createTask: protectedProcedure
    .input(
      z.object({
        flockId: z.string().min(1),
        title: z.string().trim().min(1).max(TASK_TEXT_MAX),
        description: z.string().trim().max(TASK_TEXT_MAX).default(""),
        dueDate: z.date(),
        recurrence: z.string().max(16).default(""),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return tasksService.createTaskForUser(input, ctx.session.user.id);
    }),
  markComplete: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        recurrence: z.string().default(""),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return tasksService.markTaskAsComplete(input.id, input.recurrence, ctx.session.user.id);
    }),
  updateTask: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        title: z.string(),
        description: z.string().default(""),
        dueDate: z.date(),
        recurrence: z.string().default(""),
        status: z.string().default("Incomplete"),
        completed: z.boolean().default(false),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return tasksService.updateTask(input, ctx.session.user.id);
    }),
  deleteTask: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      return tasksService.deleteTask(input.id, ctx.session.user.id);
    }),
});
