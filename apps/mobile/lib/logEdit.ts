import { ENTRY_NOTE_MAX, type DateOnly } from "@flocknerd/shared";

import type { Breed, Draft } from "../components/sheets/LogDetailsSheet";
import { isAlreadyDeleted } from "./historyFeed";

/** The saved egg log an edit starts from. */
export type LogEditTarget = {
  id: string;
  flockId: string;
  date: DateOnly;
  count: number;
  breedId: string | null;
  notes: string | null;
};

/** What `logs.updateLog` takes: the row by id, never its flock. */
export type LogUpdateInput = { id: string; date: DateOnly; count: number; breedId: string | null; notes: string };

/** The target flock's breed list: still loading, loaded, or failed (editing then goes on with the breed untouched). */
export type BreedsState = "loading" | "ready" | "failed";

/** The breed query's state: loaded data wins (even after a failed refetch); an error with no data is "failed". */
export function breedsStateOf(q: { data: unknown; isError: boolean }): BreedsState {
  if (q.data !== undefined) return "ready";
  return q.isError ? "failed" : "loading";
}

export const LOG_NOTES_MESSAGE = "Keep the notes under 500 characters.";

/** The edit form's starting values: the log's own breed, so it changes only when the user picks a chip. */
export function logEditDraft(t: LogEditTarget): Draft {
  return { count: t.count, date: t.date, breedId: t.breedId, notes: t.notes ?? "" };
}

/** The chips: the live breeds, plus the log's own breed even if it was deleted, in the list's order. */
export function editableBreeds<B extends Breed & { deleted: boolean }>(
  all: B[] | undefined,
  keepId: string | null,
): B[] {
  if (!all) return [];
  return all.filter((b) => !b.deleted || b.id === keepId);
}

/** Saving waits for the breeds (so a chip can't appear after the press) and for the save in flight. */
export function canSaveLogEdit(state: BreedsState, saving: boolean): boolean {
  return state !== "loading" && !saving;
}

export function logNotesError(draft: Draft): "notes" | null {
  return draft.notes.trim().length > ENTRY_NOTE_MAX ? "notes" : null;
}

/** The update for a valid draft, or null. The breed is the draft's: the log's own unless a chip changed it. */
export function logUpdateInput(t: LogEditTarget, draft: Draft): LogUpdateInput | null {
  if (logNotesError(draft) !== null) return null;
  return { id: t.id, date: draft.date, count: draft.count, breedId: draft.breedId, notes: draft.notes.trim() };
}

/** The days whose totals change: the log's day, and the new one when the date moved. */
export function logEditRefreshDays(before: DateOnly, after: DateOnly): DateOnly[] {
  return before === after ? [before] : [before, after];
}

/** A NOT_FOUND answer means the log is gone (deleted elsewhere, or not this user's). */
export function logEditFailure(e: unknown): "deleted" | "failed" {
  return isAlreadyDeleted(e) ? "deleted" : "failed";
}
