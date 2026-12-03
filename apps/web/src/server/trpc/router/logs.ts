import { z } from "zod";
import { EGG_COUNT_MAX, ENTRY_NOTE_MAX } from "@flocknerd/shared";
import { dateInput, dateOnlyInput } from "../../../lib/date-input";
import { protectedProcedure, router } from "../trpc";
import * as logsService from "../../../services/logs.service";

export const logsRouter = router({
  getLogs: protectedProcedure
    .input(z.object({ cursor: z.number().default(1) }))
    .query(async ({ input, ctx }) => {
      const [logs] = await logsService.getLogs(ctx.session.user.id, input.cursor);
      return logs;
    }),
  getLogsByFlock: protectedProcedure
    .input(z.object({ page: z.number(), flockId: z.string() }))
    .query(async ({ input, ctx }) => {
      const [logs] = await logsService.getLogs(
        ctx.session.user.id,
        input.page,
        input.flockId,
      );
      return logs;
    }),
  createLog: protectedProcedure
    .input(
      z.object({
        flockId: z.string(),
        date: dateInput,
        count: z.number(),
        breedId: z.string().optional(),
        notes: z.string().optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      return logsService.createLog(input, ctx.session.user.id);
    }),
  deleteLog: protectedProcedure
    .input(
      z.object({
        id: z.string(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      return logsService.deleteLog(input.id, ctx.session.user.id);
    }),
  updateLog: protectedProcedure
    .input(
      z.object({
        id: z.string().min(1),
        date: dateOnlyInput,
        count: z.number().int().min(0).max(EGG_COUNT_MAX),
        breedId: z.string().min(1).nullable(),
        notes: z.string().max(ENTRY_NOTE_MAX),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      return logsService.updateLog(input, ctx.session.user.id);
    }),
  getFlockLogPage: protectedProcedure
    .input(z.object({ flockId: z.string(), cursor: z.number().int().min(0).default(0) }))
    .query(async ({ input, ctx }) => {
      return logsService.getFlockLogPage({
        userId: ctx.session.user.id,
        flockId: input.flockId,
        cursor: input.cursor,
      });
    }),
});
