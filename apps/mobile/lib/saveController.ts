import type { SaveRelease } from "./currentFlock";

export type SaveControllerDeps<I> = {
  send(input: I): Promise<unknown>;
  beginSave(): SaveRelease;
  refresh(): Promise<void>;
  /** Clears the saved draft, closes the presenter and shows the toast. Runs before the refresh. */
  onSaved(): void;
  onError(e: unknown): void;
  setSaving(b: boolean): void;
  /** Runs once the server confirmed the save, before onSaved: writes what was saved into cached lists. */
  applySaved?(result: unknown, input: I): void | Promise<void>;
  /** Mirrors `locked()`: true from the press until the refresh after it has settled. */
  setLocked?(b: boolean): void;
};

export type SaveResult = "saved" | "failed" | "ignored";

/**
 * A sheet's save, free of React: one save at a time, the input untouched on failure, and the flock save lock held
 * through the refresh and released exactly once.
 */
export function createSaveController<I>(deps: SaveControllerDeps<I>): {
  save(input: I): Promise<SaveResult>;
  /** The save is being sent; cleared once it is confirmed or failed. */
  inFlight(): boolean;
  /** Also held through the refresh after a confirmed save, so nothing reopens from lists not yet re-read. */
  locked(): boolean;
} {
  // Each save holds its own token, so a finishing save never clears a newer one.
  let current: object | null = null;
  let held: object | null = null;

  const finish = (token: object) => {
    if (current !== token) return;
    current = null;
    deps.setSaving(false);
  };

  return {
    inFlight: () => current !== null,
    locked: () => held !== null,
    async save(input) {
      if (current) return "ignored";
      const token = {};
      current = token;
      held = token;
      deps.setLocked?.(true);
      deps.setSaving(true);
      const release = deps.beginSave();
      let ok = false;
      try {
        let result: unknown;
        try {
          result = await deps.send(input);
          ok = true;
        } catch (e) {
          deps.onError(e);
          return "failed";
        }
        try {
          await deps.applySaved?.(result, input);
        } catch {
          // The refresh brings the lists up to date anyway.
        }
        deps.onSaved();
        finish(token);
        // Held inside the save so the lock covers it; a failed refresh leaves stale lists to refresh on next fetch.
        try {
          await deps.refresh();
        } catch {
          // Saved either way.
        }
        return "saved";
      } finally {
        finish(token);
        release(ok ? "ok" : "failed");
        if (held === token) {
          held = null;
          deps.setLocked?.(false);
        }
      }
    },
  };
}
