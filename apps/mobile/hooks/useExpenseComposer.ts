import type { DateOnly } from "@flocknerd/shared";
import { useRef, useState, type Dispatch } from "react";

import type { ExpenseDraft } from "../lib/addDraft";
import { expenseDraftOf, type AddDrafts, type AddDraftsEvent } from "../lib/addDrafts";
import { createExpenseComposer, type ExpenseComposerDeps } from "../lib/expenseComposer";
import { refreshAfterExpense } from "../lib/refresh";
import { showErrorToast, showSuccessToast } from "../lib/toast";
import { trpc } from "../lib/trpc";
import { useCurrentFlock } from "../providers/CurrentFlockProvider";
import { useToday } from "./useToday";

export type ExpenseComposer = {
  flockId: string | null;
  flockName: string | null;
  draft: ExpenseDraft | null;
  today: DateOnly;
  saving: boolean;
  showPicker: boolean;
  patch(p: Partial<ExpenseDraft>): void;
  togglePicker(open?: boolean): void;
  /** Readies the draft for presenting; false while a save is in flight or there is no flock. */
  prepare(): boolean;
  /** Saves the draft; `onClose` closes whichever presenter started the save. */
  save(onClose: () => void): Promise<void>;
};

/**
 * The Add expense state both presenters share: the picker flag and the save. The draft lives in the provider's
 * draft store, one per flock, so it survives dismissal, segment switching and flock switching.
 */
export function useExpenseComposer(drafts: AddDrafts, dispatch: Dispatch<AddDraftsEvent>): ExpenseComposer {
  const { flockId, flock, beginSave } = useCurrentFlock();
  const today = useToday();
  const utils = trpc.useUtils();
  const createExpense = trpc.expenses.createExpense.useMutation();

  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  // The flock and close of the save in flight, read when it succeeds.
  const target = useRef<{ flockId: string; onClose: () => void } | null>(null);

  const latest = useRef<Pick<ExpenseComposerDeps, "send" | "beginSave" | "refresh">>(null!);
  latest.current = {
    send: (input) => createExpense.mutateAsync(input),
    beginSave,
    refresh: () => refreshAfterExpense(utils),
  };

  const [controller] = useState(() =>
    createExpenseComposer({
      send: (input) => latest.current.send(input),
      beginSave: () => latest.current.beginSave(),
      refresh: () => latest.current.refresh(),
      onSaved: () => {
        const saved = target.current;
        // Only the draft of the flock that was saved is cleared.
        if (saved) dispatch({ type: "savedExpense", flockId: saved.flockId });
        setShowPicker(false);
        saved?.onClose();
        showSuccessToast("Expense saved");
      },
      onError: () => showErrorToast("Couldn't save the expense. Try again."),
      setSaving: (b) => {
        setSaving(b);
        if (b) setShowPicker(false);
      },
    }),
  );

  const draft = flockId ? expenseDraftOf(drafts, flockId) : null;

  return {
    flockId,
    flockName: flock?.name ?? null,
    draft,
    today,
    saving,
    showPicker,
    patch: (p) => {
      // Changes made while the save is in flight would be dropped when the draft clears, so none are taken.
      if (!flockId || controller.inFlight()) return;
      dispatch({ type: "patchExpense", flockId, patch: p });
    },
    togglePicker: (open) => setShowPicker((p) => open ?? !p),
    prepare: () => {
      if (controller.inFlight() || !flockId) return false;
      setShowPicker(false);
      return true;
    },
    save: async (onClose) => {
      if (controller.inFlight() || !flockId || !draft) return;
      target.current = { flockId, onClose };
      await controller.save(draft, flockId, today);
    },
  };
}
