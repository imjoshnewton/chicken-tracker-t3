export type AddSegment = "expense" | "chore";

export type AddRequest = { segment?: AddSegment; flock?: { id: string; name: string } };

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
