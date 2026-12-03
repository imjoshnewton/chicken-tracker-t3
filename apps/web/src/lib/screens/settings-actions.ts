import type { SelectionSnapshot } from "../shell/sign-out";

export type { SelectionSnapshot };

export type ProfileFormState = { name: string };

export type ProfileSubmission =
  | { ok: true; input: { name: string; image: string } }
  | { ok: false; error: "name" | "long" };

/** The `updateUser` input: a trimmed, required name of at most 255 characters, and the photo URL (or ""). */
export function profileSubmission(s: ProfileFormState, image: string | null): ProfileSubmission {
  const name = s.name.trim();
  if (!name) return { ok: false, error: "name" };
  if (name.length > 255) return { ok: false, error: "long" };
  return { ok: true, input: { name, image: image ?? "" } };
}


/**
 * The `createSignOutGate` deps for Settings (the same latch / snapshot / clear / restore steps as
 * `signOutClearingSelection`, plus the gate's error report). Pending chore ticks make it wait; a completion that
 * fails while it waits blocks it. Signing out latches the shell (so its reconcile effect can't write
 * the cookie back), snapshots and clears the selection, then signs out of Clerk. If Clerk fails, the
 * snapshot is restored explicitly (releasing the latch alone re-runs nothing), then the latch is
 * released and the error reported; the gate goes back to idle. On success the page navigates away
 * with a hard load, which also discards the latch.
 */
export function signOutDeps(d: {
  pendingTicks(): number;
  completionFailures(): number;
  flush(): void;
  engageLatch(): void;
  releaseLatch(): void;
  snapshotSelection(): SelectionSnapshot;
  clearSelection(): void;
  restoreSelection(s: SelectionSnapshot): void;
  clerkSignOut(): Promise<void>;
  hardNavigateHome(): void;
  onChange(waiting: boolean): void;
  onBlocked(): void;
  onError(): void;
}) {
  return {
    busy: () => d.pendingTicks() > 0,
    failures: () => d.completionFailures(),
    flushChores: () => d.flush(),
    async signOut() {
      d.engageLatch();
      const snap = d.snapshotSelection();
      d.clearSelection();
      try {
        await d.clerkSignOut();
      } catch (e) {
        d.restoreSelection(snap);
        d.releaseLatch();
        d.onError();
        throw e;
      }
    },
    afterSignOut: () => d.hardNavigateHome(),
    onBlocked: () => d.onBlocked(),
    onChange: (waiting: boolean) => d.onChange(waiting),
  };
}

/** Save is offered only for a flock other than the current default, and not while a save runs. */
export function canSaveDefaultFlock(selected: string | null, currentDefault: string | null, busy: boolean): boolean {
  return !busy && selected !== null && selected !== currentDefault;
}

/**
 * The default-flock dialog's Save: sends the selected flock through the chooser, which ignores a
 * second call while one is saving. Moving the selection itself never sends.
 */
export async function saveDefaultFlock(
  chooser: { choose(id: string): Promise<void>; busy(): boolean },
  selected: string | null,
  currentDefault: string | null,
): Promise<void> {
  if (!canSaveDefaultFlock(selected, currentDefault, chooser.busy()) || selected === null) return;
  await chooser.choose(selected);
}
