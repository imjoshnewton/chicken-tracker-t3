import type { SaveRelease } from "./currentFlock";
import type { ExpenseEditTarget, ExpenseUpdateInput } from "./expenseEdit";
import type { HistoryExpense } from "./history";
import { savedExpenseItem } from "./historyCache";
import { createSaveController, type SaveResult } from "./saveController";

export type ExpenseEditorDeps = {
  update(input: ExpenseUpdateInput): Promise<unknown>;
  beginSave(): SaveRelease;
  refresh(): Promise<void>;
  /** Cancels the flock's History reads in flight (any of them may predate the save). */
  cancelHistory(flockId: string): Promise<void>;
  /** Keeps the row's Edit off until History has re-read it; `moved` when its day changed. */
  markPending(flockId: string, id: string, moved: boolean): void;
  /** Puts the saved expense into the cached History pages of its flock (in place, same day only). */
  applySaved(flockId: string, item: HistoryExpense): void;
  onSaved(): void;
  onError(e: unknown): void;
  setSaving(b: boolean): void;
  setLocked(b: boolean): void;
};

/**
 * The expense edit's save: the shared save controller. Once confirmed, History's reads in flight are cancelled, the
 * row is marked until History re-reads it, and the saved row is written into the cache (same day only) before the
 * presenter closes. A lock is held until History's refresh settles so no edit opens over rows not yet re-read.
 */
export function createExpenseEditor(deps: ExpenseEditorDeps): {
  save(target: ExpenseEditTarget, input: ExpenseUpdateInput): Promise<SaveResult>;
  inFlight(): boolean;
  locked(): boolean;
} {
  // The flock and saved day of the save in flight, read when it is confirmed.
  let flockId = "";
  let savedDate = "";
  const controller = createSaveController<ExpenseUpdateInput>({
    send: (input) => deps.update(input),
    beginSave: () => deps.beginSave(),
    refresh: () => deps.refresh(),
    applySaved: async (result, input) => {
      // First, before anything is written: no History read from before the save may land after it.
      const id = flockId;
      try {
        await deps.cancelHistory(id);
      } catch {
        // The refresh cancels them again.
      }
      deps.markPending(id, input.id, input.date !== savedDate);
      deps.applySaved(id, savedExpenseItem(result, input));
    },
    onSaved: () => deps.onSaved(),
    onError: (e) => deps.onError(e),
    setSaving: (b) => deps.setSaving(b),
    setLocked: (b) => deps.setLocked(b),
  });
  return {
    inFlight: controller.inFlight,
    locked: controller.locked,
    async save(target, input) {
      if (controller.locked()) return "ignored";
      flockId = target.flockId;
      savedDate = target.date;
      return controller.save(input);
    },
  };
}
