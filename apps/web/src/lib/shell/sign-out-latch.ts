/**
 * Set while a sign out clears the flock selection, so the shell's reconcile effect can't write the
 * cookie back from a stale server prop during the cleanup. A module singleton: the hard navigation
 * that ends a sign out discards it; a failed sign out releases it.
 */
let engaged = false;

export const signOutLatch = {
  engage(): void {
    engaged = true;
  },
  release(): void {
    engaged = false;
  },
  engaged(): boolean {
    return engaged;
  },
};

/** The reconcile writes to make: none while a sign out is under way. */
export function reconcileUnlessSigningOut(
  isEngaged: boolean,
  next: { cookie: string | null; store: string | null },
): { cookie: string | null; store: string | null } {
  return isEngaged ? { cookie: null, store: null } : next;
}
