import {
  APPLE_ID_MISMATCH,
  APPLE_REVOKE_FAILED,
  DELETE_ACCOUNT_FAILED,
  deleteConfirmationMatches,
  type AppleRevocation,
  type DeletionCompletion,
} from "@flocknerd/shared";

/** What Apple gave for confirming the deletion. */
export type AppleCode =
  | { kind: "code"; code: string }
  | { kind: "not-apple" }
  | { kind: "unavailable" }
  | { kind: "cancelled" };

export type AppleCodeDeps = {
  appleLinked: boolean;
  platform: string;
  available(): Promise<boolean>;
  signIn(): Promise<{ authorizationCode: string | null }>;
};

/**
 * A fresh Sign in with Apple authorization code, so the server can revoke the account's Apple authorization.
 * Not linked → `not-apple`; not iOS, unavailable or no code → `unavailable`; the person cancels → `cancelled`.
 */
export async function appleCodeFor(x: AppleCodeDeps): Promise<AppleCode> {
  if (!x.appleLinked) return { kind: "not-apple" };
  if (x.platform !== "ios") return { kind: "unavailable" };
  if (!(await x.available())) return { kind: "unavailable" };
  let result: { authorizationCode: string | null };
  try {
    result = await x.signIn();
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code === "ERR_REQUEST_CANCELED") return { kind: "cancelled" };
    throw e;
  }
  return result.authorizationCode ? { kind: "code", code: result.authorizationCode } : { kind: "unavailable" };
}

export type DeleteAccountResult = { revocation: AppleRevocation | null; completion: DeletionCompletion };

/**
 * Why `resumeAccountDeletion` failed: `gone` when the session's Clerk user no longer exists (the deletion got that
 * far), `noDeletion` when the server has no tombstoned row for it (finished already, or never tombstoned).
 */
export type ResumeErrorKind = "gone" | "noDeletion" | "other";

export function resumeErrorKind(e: unknown): ResumeErrorKind {
  if (!e || typeof e !== "object") return "other";
  const err = e as { name?: unknown; data?: { code?: unknown } | null };
  if (err.name !== "TRPCClientError") return "other";
  if (err.data?.code === "UNAUTHORIZED") return "gone";
  if (err.data?.code === "PRECONDITION_FAILED") return "noDeletion";
  return "other";
}

/** What a resume that found the account already gone leaves with: there's no revocation to report. */
const RESUMED_GONE: DeleteAccountResult = { revocation: null, completion: "done" };

/**
 * The deleting view's Retry, for an account the server reported as tombstoned: finish the deletion, then leave
 * as deleted. No row any more, or the Clerk user gone, means it already finished elsewhere (the finisher or
 * another device), so that leaves as deleted too. `finish` rejecting (the mark wasn't saved) is a failure.
 */
export async function resumeDeletion(deps: {
  resume(): Promise<unknown>;
  finish(r: DeleteAccountResult): Promise<void>;
}): Promise<"deleted" | "failed"> {
  let result = RESUMED_GONE;
  try {
    const r = (await deps.resume()) as DeleteAccountResult | undefined;
    if (r) result = { revocation: null, completion: r.completion };
  } catch (e) {
    if (resumeErrorKind(e) === "other") return "failed";
  }
  try {
    await deps.finish(result);
  } catch {
    return "failed";
  }
  return "deleted";
}

export type DeleteAccountFlowDeps = {
  send(code?: string): Promise<DeleteAccountResult>;
  /** Continues a deletion the server already tombstoned (no Apple code needed). */
  resume(): Promise<DeleteAccountResult>;
  busy(): boolean;
  appleCode(): Promise<AppleCode>;
  /** Local cleanup after the server deleted the account; it sets the deleted mark first. */
  finish(r: DeleteAccountResult): Promise<void>;
  onError(e: unknown): void;
  /** `finish` failed after the server deleted the account: a retry only re-runs `finish` with the kept result. */
  onUnfinished(e: unknown): void;
  setDeleting(b: boolean): void;
};

export type DeleteRequestOutcome =
  | "deleted"
  | "unfinished"
  | "failed"
  | "ignored"
  | "blocked"
  | "mismatch"
  | "cancelled";

/**
 * One delete per press: a synchronous in-flight flag, released once on every path that leaves the person on the
 * screen. Apple is asked on every request, since its code is single-use. Once the server has deleted the account its
 * result is kept: if the local cleanup fails, a retry re-runs only the cleanup with that result (so a manual Apple
 * step isn't lost), and never asks Apple or the server again. After `DELETE_ACCOUNT_FAILED` the row may already be
 * tombstoned (the server ignores a new Apple code then), so the next press resumes instead; only if the server has
 * no deletion under way does it ask Apple and delete as usual.
 */
export function createDeleteAccountFlow(deps: DeleteAccountFlowDeps) {
  let running = false;
  let deleted: DeleteAccountResult | null = null;
  let maybeTombstoned = false;

  const release = () => {
    running = false;
    deps.setDeleting(false);
  };

  const fail = (e: unknown): DeleteRequestOutcome => {
    release();
    deps.onError(e);
    return "failed";
  };

  async function finishUp(result: DeleteAccountResult): Promise<DeleteRequestOutcome> {
    try {
      await deps.finish(result);
    } catch (e) {
      release();
      deps.onUnfinished(e);
      return "unfinished";
    }
    // The account is gone and the screen is leaving: the flag stays held so nothing sends again.
    return "deleted";
  }

  async function request(text: string): Promise<DeleteRequestOutcome> {
    if (running) return "ignored";
    if (deleted) {
      running = true;
      deps.setDeleting(true);
      return finishUp(deleted);
    }
    if (!deleteConfirmationMatches(text)) return "mismatch";
    if (deps.busy()) return "blocked";
    running = true;
    deps.setDeleting(true);

    if (maybeTombstoned) {
      try {
        const resumed = await deps.resume();
        deleted = { revocation: null, completion: resumed.completion };
        return finishUp(deleted);
      } catch (e) {
        const kind = resumeErrorKind(e);
        if (kind === "gone") {
          deleted = RESUMED_GONE;
          return finishUp(deleted);
        }
        if (kind === "other") return fail(e);
        // No deletion under way: it failed before the tombstone, so start over with Apple.
        maybeTombstoned = false;
      }
    }

    let apple: AppleCode;
    try {
      apple = await deps.appleCode();
    } catch (e) {
      return fail(e);
    }
    if (apple.kind === "cancelled") {
      release();
      return "cancelled";
    }

    let result: DeleteAccountResult;
    try {
      result = await deps.send(apple.kind === "code" ? apple.code : undefined);
    } catch (e) {
      if (e instanceof Error && e.message === DELETE_ACCOUNT_FAILED) maybeTombstoned = true;
      return fail(e);
    }
    deleted = result;
    return finishUp(result);
  }

  return { request, inFlight: () => running, serverDeleted: () => deleted !== null };
}

export const DELETE_FALLBACK_MESSAGE = "Couldn't delete your account. Try again.";

/** The server deleted the account but the phone couldn't finish (save the mark, sign out). */
export const DELETE_UNFINISHED_MESSAGE =
  "Your account was deleted, but FlockNerd couldn't finish signing you out on this phone. Try again.";

/** Shown under the button when the person cancels Apple's confirmation. */
export const APPLE_NEEDED_MESSAGE = "Sign in with Apple is needed to delete this account. Try again.";

const SERVER_MESSAGES = new Set<string>([DELETE_ACCOUNT_FAILED, APPLE_REVOKE_FAILED, APPLE_ID_MISMATCH]);

/**
 * What a failed delete shows: the server's own message for the deletion errors, else a generic one. A different
 * Apple ID also shows under the button, since only signing in with the right one fixes it. Once the server deleted
 * the account, any failure says so, under the button too.
 */
export function deleteAccountError(
  e: unknown,
  state: { serverDeleted: boolean } = { serverDeleted: false },
): { toast: string; inline: string | null } {
  if (state.serverDeleted) return { toast: DELETE_UNFINISHED_MESSAGE, inline: DELETE_UNFINISHED_MESSAGE };
  const message = e instanceof Error ? e.message : null;
  if (message !== null && SERVER_MESSAGES.has(message)) {
    return { toast: message, inline: message === APPLE_ID_MISMATCH ? message : null };
  }
  return { toast: DELETE_FALLBACK_MESSAGE, inline: null };
}

/** Whether the Clerk user signs in with Apple, from its external accounts' providers. */
export function hasAppleSignIn(providers: readonly string[]): boolean {
  return providers.some((p) => p === "apple" || p === "oauth_apple");
}
