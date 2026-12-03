import type { DateOnly } from "@flocknerd/shared";

import { effectiveDate, type ExpenseDraft } from "./addDraft";
import { parseAmount } from "./amount";
import { expenseDraftError } from "./expenseEdit";
import { createSaveController, type SaveControllerDeps, type SaveResult } from "./saveController";

export type ExpenseInput = { flockId: string; date: DateOnly; amount: number; category: string; memo?: string };

export type ExpenseComposerDeps = SaveControllerDeps<ExpenseInput>;

/** `"invalid"`: over a shared limit (amount or note); nothing was sent and the draft is as typed. */
export type ExpenseSaveResult = SaveResult | "invalid";

/**
 * The Add expense save: builds the input from the draft, then saves it through the shared save controller (one save
 * at a time, the draft untouched on failure, the flock save lock held through the refresh and released once).
 */
export function createExpenseComposer(deps: ExpenseComposerDeps): {
  save(draft: ExpenseDraft, flockId: string, today: DateOnly): Promise<ExpenseSaveResult>;
  inFlight(): boolean;
} {
  const controller = createSaveController(deps);
  return {
    inFlight: controller.inFlight,
    async save(draft, flockId, today) {
      if (controller.inFlight()) return "ignored";
      const error = expenseDraftError(draft);
      // An unreadable amount can't be pressed (the button is disabled); the limits are said under their field.
      if (error === "amount") return "ignored";
      if (error !== null) return "invalid";
      const amount = parseAmount(draft.amount)!;
      // The target is captured now; the result applies only to it.
      const memo = draft.memo.trim();
      return controller.save({
        flockId,
        date: effectiveDate(draft, today),
        amount,
        category: draft.category,
        ...(memo ? { memo } : {}),
      });
    },
  };
}
