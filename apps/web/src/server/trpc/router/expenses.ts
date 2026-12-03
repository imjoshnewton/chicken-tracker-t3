import { z } from "zod";
import { CATEGORY_MAX, ENTRY_NOTE_MAX } from "@flocknerd/shared";
import { dateInput, dateOnlyInput } from "../../../lib/date-input";
import { protectedProcedure, router } from "../trpc";
import * as expensesService from "../../../services/expenses.service";

export const expensesRouter = router({
  getExpenses: protectedProcedure
    .input(z.object({ cursor: z.number().default(1) }))
    .query(async ({ input, ctx }) => {
      const [expenses] = await expensesService.getExpenses(ctx.session.user.id, input.cursor);
      return expenses;
    }),
  createExpense: protectedProcedure
    .input(
      z.object({
        flockId: z.string(),
        date: dateInput,
        amount: z.number(),
        memo: z.string().optional(),
        category: z.string(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      return expensesService.createExpense(input, ctx.session.user.id);
    }),
  deleteExpense: protectedProcedure
    .input(
      z.object({
        id: z.string(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      return expensesService.deleteExpense(input.id, ctx.session.user.id);
    }),
  updateExpense: protectedProcedure
    .input(
      z.object({
        id: z.string().min(1),
        date: dateOnlyInput,
        // No stricter than createExpense, so any stored expense can be saved again; the
        // category is only capped at its varchar(255) column.
        amount: z.number(),
        category: z.string().trim().max(CATEGORY_MAX),
        memo: z.string().max(ENTRY_NOTE_MAX),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      return expensesService.updateExpense(input, ctx.session.user.id);
    }),
  getFlockExpensePage: protectedProcedure
    .input(z.object({ flockId: z.string(), cursor: z.number().int().min(0).default(0) }))
    .query(async ({ input, ctx }) => {
      return expensesService.getFlockExpensePage({
        userId: ctx.session.user.id,
        flockId: input.flockId,
        cursor: input.cursor,
      });
    }),
});
