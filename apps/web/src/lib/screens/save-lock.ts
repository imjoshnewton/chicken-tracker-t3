/**
 * One submission lock for a dialog holding several forms: at most one save in flight at a time. `holder` is the
 * form whose save is running, or null when none is.
 */
export type SaveHolder<K extends string> = K | null;

/** Takes the lock for `who` when it is free; refused (holder unchanged) while any save, even `who`'s, runs. */
export function acquireSave<K extends string>(
  holder: SaveHolder<K>,
  who: K,
): { ok: boolean; holder: SaveHolder<K> } {
  return holder === null ? { ok: true, holder: who } : { ok: false, holder };
}

/** Frees the lock if `who` holds it; another form ending can never free a save still running. */
export function releaseSave<K extends string>(holder: SaveHolder<K>, who: K): SaveHolder<K> {
  return holder === who ? null : holder;
}

/** What a form gets from its dialog: `acquire` before saving (false = another save runs, don't start), `release` after. */
export type SaveLock = { acquire(): boolean; release(): void };

/** The form switcher stays put while a save is in flight. */
export function canSwitchSegment(holder: SaveHolder<string>): boolean {
  return holder === null;
}
