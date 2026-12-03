import { emptyExpenseDraft, newChoreForm, type ChoreFormState, type ExpenseDraft } from "@flocknerd/shared";

/** The Add sheet's unsaved drafts, one per flock and form. They survive dismissal and segment switching. */
export type AddDrafts = { expense: Record<string, ExpenseDraft>; chore: Record<string, ChoreFormState> };

export type AddDraftsEvent =
  | { type: "patchExpense"; flockId: string; patch: Partial<ExpenseDraft> }
  | { type: "patchChore"; flockId: string; patch: Partial<ChoreFormState> }
  | { type: "savedExpense"; flockId: string }
  | { type: "savedChore"; flockId: string };

export const emptyAddDrafts: AddDrafts = { expense: {}, chore: {} };

export function expenseDraftOf(s: AddDrafts, flockId: string): ExpenseDraft {
  return s.expense[flockId] ?? emptyExpenseDraft(flockId);
}

/** A flock with no chore draft gets a new chore: due tomorrow (from `now`) at 7:00. */
export function choreDraftOf(s: AddDrafts, flockId: string, now: () => Date): ChoreFormState {
  return s.chore[flockId] ?? newChoreForm(now());
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

/** Pure; `now` gives the default due day of a chore draft started by a patch. A save clears only its own draft. */
export function addDraftsReducer(s: AddDrafts, e: AddDraftsEvent, now: () => Date): AddDrafts {
  switch (e.type) {
    case "patchExpense":
      return {
        ...s,
        expense: { ...s.expense, [e.flockId]: { ...expenseDraftOf(s, e.flockId), ...e.patch, flockId: e.flockId } },
      };
    case "patchChore":
      return { ...s, chore: { ...s.chore, [e.flockId]: { ...choreDraftOf(s, e.flockId, now), ...e.patch } } };
    case "savedExpense":
      return { ...s, expense: without(s.expense, e.flockId) };
    case "savedChore":
      return { ...s, chore: without(s.chore, e.flockId) };
  }
}
