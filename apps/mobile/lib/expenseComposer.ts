import type { DateOnly } from "@flocknerd/shared";

import { effectiveDate, type ExpenseDraft } from "./addDraft";
import { parseAmount } from "./amount";
import type { SaveRelease } from "./currentFlock";

export type ExpenseInput = { flockId: string; date: DateOnly; amount: number; category: string; memo?: string };

export type ExpenseComposerDeps = {
  send(input: ExpenseInput): Promise<unknown>;
  beginSave(): SaveRelease;
  refresh(): Promise<void>;
  /** Clears the saved draft, closes the presenter and shows the toast. */
  onSaved(): void;
  onError(): void;
  setSaving(b: boolean): void;
};

export type ExpenseSaveResult = "saved" | "failed" | "ignored";

/**
 * The Add sheet's save, free of React: one save at a time, the draft untouched on failure, and the flock save lock
 * held through the refresh and released exactly once.
 */
export function createExpenseComposer(deps: ExpenseComposerDeps): {
  save(draft: ExpenseDraft, flockId: string, today: DateOnly): Promise<ExpenseSaveResult>;
  inFlight(): boolean;
} {
  // Each save holds its own token, so a finishing save never clears a newer one.
  let current: object | null = null;

  const finish = (token: object) => {
    if (current !== token) return;
    current = null;
    deps.setSaving(false);
  };

  return {
    inFlight: () => current !== null,
    async save(draft, flockId, today) {
      if (current) return "ignored";
      const amount = parseAmount(draft.amount);
      if (amount === null) return "ignored";
      // The target is captured now; the result applies only to it.
      const memo = draft.memo.trim();
      const input: ExpenseInput = {
        flockId,
        date: effectiveDate(draft, today),
        amount,
        category: draft.category,
        ...(memo ? { memo } : {}),
      };
      const token = {};
      current = token;
      deps.setSaving(true);
      const release = deps.beginSave();
      let ok = false;
      try {
        try {
          await deps.send(input);
          ok = true;
        } catch {
          deps.onError();
          return "failed";
        }
        deps.onSaved();
        finish(token);
        // Held inside the save so the lock covers it; a failed refresh leaves stale lists to refresh on next fetch.
        try {
          await deps.refresh();
        } catch {
          // The expense is saved either way.
        }
        return "saved";
      } finally {
        finish(token);
        release(ok ? "ok" : "failed");
      }
    },
  };
}
