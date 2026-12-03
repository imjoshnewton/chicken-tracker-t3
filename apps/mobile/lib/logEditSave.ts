import type { DateOnly } from "@flocknerd/shared";

import type { SaveRelease } from "./currentFlock";
import type { HistoryEgg } from "./history";
import { savedLogItem } from "./historyCache";
import { logEditFailure, logEditRefreshDays, type LogEditTarget, type LogUpdateInput } from "./logEdit";

export type LogEditSaverDeps = {
  update(input: LogUpdateInput): Promise<unknown>;
  beginSave(): SaveRelease;
  /** `refreshAfterLog` for the flock: re-reads the days' totals, then `rest` refreshes everything else. */
  refresh(flockId: string, days: DateOnly | DateOnly[]): Promise<{ rest: Promise<void> }>;
  /** Cancels the flock's History reads in flight (any of them may predate the save). */
  cancelHistory(flockId: string): Promise<void>;
  /** Keeps the row's Edit off until History has re-read it; `moved` when its day changed. */
  markPending(flockId: string, id: string, moved: boolean): void;
  /** Puts the saved log into the cached History pages of its flock (in place, same day only). */
  applySaved(flockId: string, item: HistoryEgg): void;
  /** Closes the sheet and confirms the save. */
  onSaved(): void;
  /** Says the log is gone and closes the sheet. */
  onDeleted(): void;
  /** Says the save failed; the edit stays as typed. */
  onFailed(): void;
  setSaving(b: boolean): void;
  /** True from the press until the refresh after it has settled (or at once after a failure). */
  setLocked(b: boolean): void;
};

export type LogEditSaveResult = "saved" | "deleted" | "failed" | "ignored";

/**
 * The egg-log edit's save, free of React: one request per press, the flock save lock released exactly once, the saved
 * row written into History's cache before the sheet closes, and the edit lock held until History's refresh settles
 * so the log can't be reopened from rows not yet re-read.
 */
export function createLogEditSaver(deps: LogEditSaverDeps): {
  save(t: LogEditTarget, input: LogUpdateInput): Promise<LogEditSaveResult>;
  inFlight(): boolean;
  locked(): boolean;
} {
  // Each save holds its own token, so a finishing save never clears a newer one.
  let current: object | null = null;
  let held: object | null = null;

  const done = (token: object) => {
    if (current !== token) return;
    current = null;
    deps.setSaving(false);
  };

  const settle = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch {
      // Saved either way; stale lists refresh on their next fetch.
    }
  };

  return {
    inFlight: () => current !== null,
    locked: () => held !== null,
    async save(t, input) {
      if (current || held) return "ignored";
      const token = {};
      current = token;
      held = token;
      deps.setLocked(true);
      deps.setSaving(true);
      const release = deps.beginSave();
      let ok = false;
      try {
        let row: unknown;
        try {
          row = await deps.update(input);
          ok = true;
        } catch (e) {
          if (logEditFailure(e) === "deleted") {
            done(token);
            deps.onDeleted();
            await settle(deps.refresh(t.flockId, t.date).then(({ rest }) => rest));
            return "deleted";
          }
          deps.onFailed();
          return "failed";
        }
        // First, before anything is written or awaited: no History read from before the save may land after it.
        try {
          await deps.cancelHistory(t.flockId);
        } catch {
          // The refresh cancels them again.
        }
        deps.markPending(t.flockId, t.id, input.date !== t.date);
        try {
          deps.applySaved(t.flockId, savedLogItem(row, input));
        } catch {
          // The refresh brings History up to date anyway.
        }
        // Both days' totals are re-read together, then everything else refreshes once.
        let rest: Promise<void> = Promise.resolve();
        try {
          ({ rest } = await deps.refresh(t.flockId, logEditRefreshDays(t.date, input.date)));
        } catch {
          // Saved either way.
        }
        done(token);
        deps.onSaved();
        await settle(rest);
        return "saved";
      } finally {
        done(token);
        release(ok ? "ok" : "failed");
        if (held === token) {
          held = null;
          deps.setLocked(false);
        }
      }
    },
  };
}
