import { z } from "zod";
import { protectedProcedure, router } from "../trpc";
import { dateRangeInput, monthSummaryInput } from "../../../lib/date-input";
import * as statsService from "../../../services/stats.service";

export const statsRouter = router({
  getDailyTotals: protectedProcedure
    .input(dateRangeInput)
    .query(async ({ input, ctx }) => {
      return statsService.getDailyTotals({
        userId: ctx.session.user.id,
        flockId: input.flockId,
        from: input.from,
        to: input.to,
      });
    }),
  getBreedRates: protectedProcedure
    .input(dateRangeInput)
    .query(async ({ input, ctx }) => {
      return statsService.getBreedRates({
        userId: ctx.session.user.id,
        flockId: input.flockId,
        from: input.from,
        to: input.to,
      });
    }),
  getRangeExpenses: protectedProcedure
    .input(dateRangeInput)
    .query(async ({ input, ctx }) => {
      return statsService.getRangeExpenses({
        userId: ctx.session.user.id,
        flockId: input.flockId,
        from: input.from,
        to: input.to,
      });
    }),
  getMonthSummary: protectedProcedure
    .input(monthSummaryInput)
    .query(async ({ input, ctx }) => {
      return statsService.getMonthSummary({
        userId: ctx.session.user.id,
        flockId: input.flockId,
        month: input.month,
        today: input.today,
      });
    }),
  getStats: protectedProcedure
    .input(
      z.object({
        flockId: z.string(),
        range: z.object({
          from: z.date(),
          to: z.date(),
        }),
        today: z.union([z.date(), z.string()]),
        breedFilter: z.array(z.string()).nullable().optional(),
      }),
    )
    .query(async ({ input, ctx }) => {
      return statsService.getStats({
        userId: ctx.session.user.id,
        flockId: input.flockId,
        range: input.range,
        today: input.today,
        breedFilter: input.breedFilter,
      });
    }),
  getExpenseStats: protectedProcedure
    .input(
      z.object({
        today: z.union([z.date(), z.string()]),
        flockId: z.string(),
        numMonths: z.number().default(6),
      }),
    )
    .query(async ({ input, ctx }) => {
      return statsService.getExpenseStats({
        userId: ctx.session.user.id,
        today: input.today,
        flockId: input.flockId,
        numMonths: input.numMonths,
      });
    }),
  getFlockSummary: protectedProcedure
    .input(
      z.object({ flockId: z.string(), month: z.string(), year: z.string() }),
    )
    .query(async ({ input, ctx }) => {
      return statsService.getFlockSummary({
        userId: ctx.session.user.id,
        flockId: input.flockId,
        month: input.month,
        year: input.year,
      });
    }),
  getBreedStats: protectedProcedure
    .input(
      z.object({ today: z.union([z.date(), z.string()]), flockId: z.string() }),
    )
    .query(async ({ input, ctx }) => {
      return statsService.getBreedStats({
        userId: ctx.session.user.id,
        today: input.today,
        flockId: input.flockId,
      });
    }),
});
