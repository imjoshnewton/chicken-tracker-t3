import type { DateOnly } from "@flocknerd/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type Dispatch, type MutableRefObject } from "react";
import { AccessibilityInfo } from "react-native";

import type { ExpenseDraft } from "../lib/addDraft";
import { expenseDraftOf, type AddDrafts, type AddDraftsEvent } from "../lib/addDrafts";
import { createExpenseComposer, type ExpenseComposerDeps } from "../lib/expenseComposer";
import { createExpenseEditor } from "../lib/expenseEditor";
import {
  EXPENSE_ERROR_MESSAGES,
  expenseDraftError,
  expenseEditFailure,
  expenseUpdateInput,
  type ExpenseEditTarget,
  type ExpenseFieldError,
  type ExpenseUpdateInput,
} from "../lib/expenseEdit";
import type { HistoryExpense } from "../lib/history";
import { cancelHistory, patchHistoryRow, pendingHistoryEdits } from "../lib/historyEdits";
import { refreshAfterExpense } from "../lib/refresh";
import { showErrorToast, showSuccessToast } from "../lib/toast";
import { trpc } from "../lib/trpc";
import { useCurrentFlock } from "../providers/CurrentFlockProvider";
import { useToday } from "./useToday";

/** What the form registers so a limit error can move focus to that input. */
export type ExpenseFieldFocus = Partial<Record<ExpenseFieldError, { focus(): void } | null>>;

export type ExpenseComposer = {
  flockId: string | null;
  flockName: string | null;
  /** The edit draft while editing, else the current flock's create draft. */
  draft: ExpenseDraft | null;
  /** The expense being edited, or null when adding. */
  editing: ExpenseEditTarget | null;
  /** The limit the last press ran into; cleared when that field changes. */
  error: ExpenseFieldError | null;
  today: DateOnly;
  saving: boolean;
  /** An edit was saved and History is still re-reading it: no edit opens until it settles. */
  editLocked: boolean;
  showPicker: boolean;
  patch(p: Partial<ExpenseDraft>): void;
  togglePicker(open?: boolean): void;
  /** Readies the create draft for presenting; false while a save is in flight or there is no flock. */
  prepare(): boolean;
  /** Starts editing `t`; false while a save or an edit's refresh is pending. The create drafts are left alone. */
  startEdit(t: ExpenseEditTarget): boolean;
  /** Ends the edit (on dismissal); its unsaved changes are dropped. */
  endEdit(): void;
  /** Saves the edit or the create draft; `onClose` closes whichever presenter started the save. */
  save(onClose: () => void): Promise<void>;
  /** Filled by the form: how to focus each limited input. */
  fields: MutableRefObject<ExpenseFieldFocus>;
};

const clears: Partial<Record<keyof ExpenseDraft, ExpenseFieldError>> = { amount: "amountMax", memo: "memo" };

/**
 * The Add expense state both presenters share: the picker flag, the field error and the saves. The drafts live in the
 * provider's draft store: one create draft per flock (surviving dismissal, segment and flock switching) and the edit,
 * held apart so editing never disturbs them.
 */
export function useExpenseComposer(drafts: AddDrafts, dispatch: Dispatch<AddDraftsEvent>): ExpenseComposer {
  const { flockId, flock, beginSave } = useCurrentFlock();
  const today = useToday();
  const utils = trpc.useUtils();
  const queryClient = useQueryClient();
  const createExpense = trpc.expenses.createExpense.useMutation();
  const updateExpense = trpc.expenses.updateExpense.useMutation();

  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editLocked, setEditLocked] = useState(false);
  const [error, setError] = useState<ExpenseFieldError | null>(null);
  const fields = useRef<ExpenseFieldFocus>({});
  // The flock (create) and close of the save in flight, read when it settles.
  const target = useRef<{ flockId: string; onClose: () => void } | null>(null);

  const latest = useRef<
    Pick<ExpenseComposerDeps, "send" | "beginSave" | "refresh"> & {
      update(input: ExpenseUpdateInput): Promise<unknown>;
      applySaved(flockId: string, item: HistoryExpense): void;
      cancelHistory(flockId: string): Promise<void>;
    }
  >(null!);
  latest.current = {
    send: (input) => createExpense.mutateAsync(input),
    update: (input) => updateExpense.mutateAsync(input),
    beginSave,
    refresh: () => refreshAfterExpense(utils),
    applySaved: (id, item) => patchHistoryRow(queryClient, "expense", id, item),
    cancelHistory: (id) => cancelHistory(queryClient, "expense", id),
  };

  const savingChanged = (b: boolean) => {
    setSaving(b);
    if (b) setShowPicker(false);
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
      setSaving: savingChanged,
    }),
  );

  const [editor] = useState(() =>
    createExpenseEditor({
      update: (input) => latest.current.update(input),
      beginSave: () => latest.current.beginSave(),
      refresh: () => latest.current.refresh(),
      cancelHistory: (id) => latest.current.cancelHistory(id),
      markPending: (id, rowId, moved) => pendingHistoryEdits.mark("expense", id, rowId, moved),
      applySaved: (id, item) => latest.current.applySaved(id, item),
      onSaved: () => {
        dispatch({ type: "endEdit" });
        setShowPicker(false);
        target.current?.onClose();
        showSuccessToast("Expense saved");
      },
      onError: (e) => {
        if (expenseEditFailure(e) === "deleted") {
          showErrorToast("That expense was deleted.");
          dispatch({ type: "endEdit" });
          setShowPicker(false);
          target.current?.onClose();
          void latest.current.refresh().catch(() => {});
          return;
        }
        // The edit stays as typed for another try.
        showErrorToast("Couldn't save the expense. Try again.");
      },
      setSaving: savingChanged,
      setLocked: setEditLocked,
    }),
  );

  const inFlight = () => controller.inFlight() || editor.inFlight();
  const editing = drafts.edit?.target ?? null;
  const draft = drafts.edit ? drafts.edit.draft : flockId ? expenseDraftOf(drafts, flockId) : null;

  const refuse = (field: ExpenseFieldError) => {
    // The typed text stays as typed, over the limit included; the field says what to fix.
    setError(field);
    setShowPicker(false);
    AccessibilityInfo.announceForAccessibility(EXPENSE_ERROR_MESSAGES[field]);
    fields.current[field]?.focus();
  };

  return {
    flockId,
    flockName: flock?.name ?? null,
    draft,
    editing,
    error,
    today,
    saving,
    editLocked,
    showPicker,
    fields,
    patch: (p) => {
      // Changes made while the save is in flight would be dropped when the draft clears, so none are taken.
      if (inFlight()) return;
      if (drafts.edit) dispatch({ type: "patchEdit", patch: p });
      else if (flockId) dispatch({ type: "patchExpense", flockId, patch: p });
      else return;
      setError((e) => (e && (Object.keys(p) as (keyof ExpenseDraft)[]).some((k) => clears[k] === e) ? null : e));
    },
    togglePicker: (open) => setShowPicker((p) => open ?? !p),
    prepare: () => {
      if (inFlight() || !flockId) return false;
      // A presenter only opens closed, so any edit left over is stale.
      dispatch({ type: "endEdit" });
      setShowPicker(false);
      setError(null);
      return true;
    },
    startEdit: (t) => {
      // Not over History rows still being re-read after the last edit, which could write old values back.
      if (inFlight() || editor.locked()) return false;
      dispatch({ type: "startEdit", target: t });
      setShowPicker(false);
      setError(null);
      return true;
    },
    endEdit: () => {
      if (inFlight()) return;
      dispatch({ type: "endEdit" });
      setShowPicker(false);
      setError(null);
    },
    save: async (onClose) => {
      if (inFlight() || !draft) return;
      if (drafts.edit) {
        const problem = expenseDraftError(draft);
        if (problem === "amount") return;
        if (problem !== null) return refuse(problem);
        const input = expenseUpdateInput(drafts.edit.target, draft);
        if (!input) return;
        setError(null);
        target.current = { flockId: drafts.edit.target.flockId, onClose };
        await editor.save(drafts.edit.target, input);
        return;
      }
      if (!flockId) return;
      target.current = { flockId, onClose };
      const result = await controller.save(draft, flockId, today);
      if (result === "invalid") {
        const problem = expenseDraftError(draft);
        if (problem === "amountMax" || problem === "memo") refuse(problem);
        return;
      }
      if (result === "saved") setError(null);
    },
  };
}
