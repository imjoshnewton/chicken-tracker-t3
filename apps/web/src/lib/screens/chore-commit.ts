import { utcTimestamp, withTaskCompleted, type ChoreCompletion } from "@flocknerd/shared";

export type ChoreCommitDeps = {
  markComplete(i: { id: string; recurrence: string }): Promise<{ completedAt: string | null } | undefined>;
  /** Updates the cached `flocks.getFlock` data of `flockId`. */
  setFlockData(
    flockId: string,
    update: <F extends { tasks: { id: string }[] }>(old: F | undefined) => F | undefined,
  ): void;
  invalidateFlock(flockId: string): Promise<unknown>;
  /** The save resolved: the provider settles the entry once the refreshed list shows it. */
  markCommitted(id: string, flockId: string): void;
  onError(): void;
  now(): Date;
};

/**
 * Commits one chore completion. A failed save reports through `onError` and rejects (the
 * controller drops the entry, so the row returns to open). A successful save goes straight into
 * that flock's cached detail, so the chore shows as confirmed without waiting for a refetch; the
 * refetch is not awaited and its failure is swallowed (the save is done).
 */
export async function commitCompletion(c: ChoreCompletion, deps: ChoreCommitDeps): Promise<void> {
  let saved: { completedAt: string | null } | undefined;
  try {
    saved = await deps.markComplete({ id: c.id, recurrence: c.recurrence });
  } catch (e) {
    deps.onError();
    throw e;
  }
  const completedAt = saved?.completedAt ?? utcTimestamp(deps.now());
  deps.setFlockData(c.flockId, (old) => withTaskCompleted(old, c.id, completedAt));
  deps.markCommitted(c.id, c.flockId);
  void deps.invalidateFlock(c.flockId).catch(() => {});
}
