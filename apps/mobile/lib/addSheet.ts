import type { ChoreFormState, Recurrence } from "@flocknerd/shared";

export type AddSegment = "expense" | "chore";

/** `recurrence` preselects the repeat of a new chore draft for `flock` (an entry point like Recurring chores). */
export type AddRequest = { segment?: AddSegment; flock?: { id: string; name: string }; recurrence?: Recurrence };

export type AddView =
  | { kind: "segments"; segment: AddSegment }
  | { kind: "chore"; flockId: string; flockName: string }
  | { kind: "editExpense" };

/**
 * What Add shows when opened: a request naming a flock adds a chore to that flock alone; otherwise the segmented
 * Expense / Chore form, on the asked-for segment or the last one used.
 */
export function addView(req: AddRequest | undefined, last: AddSegment): AddView {
  if (req?.flock) return { kind: "chore", flockId: req.flock.id, flockName: req.flock.name };
  return { kind: "segments", segment: req?.segment ?? last };
}

/** The presenter's title: the flock being added to, or "Edit expense". */
export function addSheetTitle(view: AddView, currentFlockName: string | null): string {
  if (view.kind === "editExpense") return "Edit expense";
  return `Add to ${(view.kind === "chore" ? view.flockName : currentFlockName) ?? "your flock"}`;
}

/** The draft patch a request asks for: a flock's chore starting with a repeat, or null for none. */
export function choreSeed(req: AddRequest | undefined): { flockId: string; patch: Partial<ChoreFormState> } | null {
  if (!req?.flock || req.recurrence === undefined) return null;
  return { flockId: req.flock.id, patch: { recurrence: req.recurrence } };
}
