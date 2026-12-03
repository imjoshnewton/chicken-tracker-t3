import type { SaveRelease } from "./currentFlock";

export type SaveControllerDeps<I> = {
  send(input: I): Promise<unknown>;
  beginSave(): SaveRelease;
  refresh(): Promise<void>;
  /** Clears the saved draft, closes the presenter and shows the toast. Runs before the refresh. */
  onSaved(): void;
  onError(e: unknown): void;
  setSaving(b: boolean): void;
};

export type SaveResult = "saved" | "failed" | "ignored";

/**
 * A sheet's save, free of React: one save at a time, the input untouched on failure, and the flock save lock held
 * through the refresh and released exactly once.
 */
export function createSaveController<I>(deps: SaveControllerDeps<I>): {
  save(input: I): Promise<SaveResult>;
  inFlight(): boolean;
} {
  // Each save holds its own token, so a finishing save never clears a newer one.
  let current: object | null = null;

  const finish = (token: object) => {
    if (current !== token) return;
    current = null;
    deps.setSaving(false);
  };

  return {
    inFlight: () => current !== null,
    async save(input) {
      if (current) return "ignored";
      const token = {};
      current = token;
      deps.setSaving(true);
      const release = deps.beginSave();
      let ok = false;
      try {
        try {
          await deps.send(input);
          ok = true;
        } catch (e) {
          deps.onError(e);
          return "failed";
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
      }
    },
  };
}
