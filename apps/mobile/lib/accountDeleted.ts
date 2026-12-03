import type { AppleRevocation } from "@flocknerd/shared";

/** What Sign in tells someone whose account was just deleted. */
export type DeletedNotice = "deleted" | "manual-apple" | "check-apple";

export const DELETED_MARK_KEY = "flocknerd.accountDeleted";

export const DELETED_NOTICE_TEXT: Record<DeletedNotice, string> = {
  deleted: "Your account was deleted.",
  "manual-apple":
    "Your account was deleted. To finish, open Settings → Apple ID → Sign in with Apple → FlockNerd → Stop Using.",
  "check-apple":
    "Your account was deleted. If FlockNerd is still listed under Settings → Apple ID → Sign in with Apple, tap Stop Using.",
};

const NOTICES = new Set<string>(Object.keys(DELETED_NOTICE_TEXT));

export type DeletionOutcome = { revocation: AppleRevocation | null; appleLinked: boolean };

export function deletedNotice(x: DeletionOutcome): DeletedNotice {
  if (x.revocation === "manual-required") return "manual-apple";
  if (x.revocation === null && x.appleLinked) return "check-apple";
  return "deleted";
}

export type DeletedMarkStorage = {
  get(): Promise<string | null>;
  set(v: string): Promise<void>;
  clear(): Promise<void>;
};

export type DeletedMark = {
  mark(n: DeletedNotice): Promise<void>;
  load(): Promise<DeletedNotice | null>;
  isMarked(): boolean;
  clear(): Promise<void>;
};

/**
 * A persisted "this account was deleted" mark. While it is set the app treats the user as
 * signed out, even if Clerk still reports a session.
 */
export function createDeletedMark(
  storage: DeletedMarkStorage,
  onChange?: (n: DeletedNotice | null) => void,
): DeletedMark {
  let current: DeletedNotice | null = null;
  const update = (n: DeletedNotice | null) => {
    current = n;
    onChange?.(n);
  };
  return {
    async mark(n) {
      await storage.set(n);
      update(n);
    },
    async load() {
      let stored: string | null = null;
      try {
        stored = await storage.get();
      } catch {
        stored = null;
      }
      update(stored !== null && NOTICES.has(stored) ? (stored as DeletedNotice) : null);
      return current;
    },
    isMarked: () => current !== null,
    async clear() {
      await storage.clear();
      update(null);
    },
  };
}

export type AuthRoute = "toSignIn" | "toApp" | "stay";

export function authRoute(x: { isSignedIn: boolean; deleted: boolean; inAuthGroup: boolean }): AuthRoute {
  const signedIn = x.isSignedIn && !x.deleted;
  if (!signedIn && !x.inAuthGroup) return "toSignIn";
  if (signedIn && x.inAuthGroup) return "toApp";
  return "stay";
}

export type FinishDeletedDeps = {
  mark(n: DeletedNotice): Promise<void>;
  clearQueries(): void;
  signOut(): Promise<void>;
  toSignIn(): void;
  notify(): void;
};

/**
 * After the server deleted the account: mark (a failure rejects, so nothing navigates),
 * clear cached queries, sign out (a failure is logged; the mark keeps the user out),
 * go to Sign in, then notify with its own errors swallowed.
 */
export async function finishDeletedAccount(outcome: DeletionOutcome, deps: FinishDeletedDeps): Promise<void> {
  await deps.mark(deletedNotice(outcome));
  deps.clearQueries();
  try {
    await deps.signOut();
  } catch (e) {
    console.warn("Sign out after account deletion failed; the deleted mark keeps the user out.", e);
  }
  deps.toSignIn();
  try {
    const result = deps.notify() as unknown;
    if (result instanceof Promise) result.catch(() => {});
  } catch {
    // Notifying is optional.
  }
}
