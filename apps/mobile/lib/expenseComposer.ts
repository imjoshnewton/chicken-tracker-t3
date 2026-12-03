import type { DateOnly } from "@flocknerd/shared";

import { effectiveDate, type ExpenseDraft } from "./addDraft";
import { parseAmount } from "./amount";
import { createSaveController, type SaveControllerDeps, type SaveResult } from "./saveController";

export type ExpenseInput = { flockId: string; date: DateOnly; amount: number; category: string; memo?: string };

export type ExpenseComposerDeps = SaveControllerDeps<ExpenseInput>;

export type ExpenseSaveResult = SaveResult;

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
      const amount = parseAmount(draft.amount);
      if (amount === null) return "ignored";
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
