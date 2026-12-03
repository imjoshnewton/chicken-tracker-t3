import { clearCookie, FLOCK_COOKIE, readCookie, writeCookie } from "./cookies";
import { selectedFlockStore } from "./selected-flock-store";
import { signOutLatch } from "./sign-out-latch";

/** The flock selection a sign out clears, kept so a failed sign out can put it back. */
export type SelectionSnapshot = { store: string | null; cookie: string | null };

/** The flock selection on this browser: the selected-flock store and the `fn-flock` cookie. */
export const browserSelection = {
  snapshot: (): SelectionSnapshot => ({ store: selectedFlockStore.get(), cookie: readCookie(FLOCK_COOKIE) }),
  clear: (): void => {
    clearCookie(FLOCK_COOKIE);
    selectedFlockStore.clear();
  },
  // Explicit: releasing the latch re-runs no effect, so the shell would otherwise stay cleared.
  restore: (s: SelectionSnapshot): void => {
    if (s.cookie !== null) writeCookie(FLOCK_COOKIE, s.cookie);
    if (s.store !== null) selectedFlockStore.set(s.store);
  },
};

/**
 * Signs out so the next person on this browser starts on their own default flock: latches the shell (its
 * reconcile can't write the cookie back from a stale server prop), snapshots and clears the selection, then calls
 * `signOut`. On success the latch stays engaged until the navigation away discards it. If `signOut` fails, the
 * selection is restored, the latch released and the error rethrown.
 */
export async function signOutClearingSelection(
  signOut: () => Promise<unknown>,
  selection: {
    snapshot(): SelectionSnapshot;
    clear(): void;
    restore(s: SelectionSnapshot): void;
  } = browserSelection,
): Promise<void> {
  signOutLatch.engage();
  const snap = selection.snapshot();
  selection.clear();
  try {
    await signOut();
  } catch (e) {
    selection.restore(snap);
    signOutLatch.release();
    throw e;
  }
}
