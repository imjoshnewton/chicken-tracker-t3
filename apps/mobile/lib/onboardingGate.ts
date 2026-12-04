import { ACCOUNT_DELETION_PENDING, MISSING_ACCOUNT_MESSAGE } from "@flocknerd/shared";
import type { QueryObserverResult } from "@tanstack/react-query";

/**
 * Why the gate's read failed: the account row isn't there yet (the sign-up webhook hasn't run), the session is
 * no longer valid, the account is being deleted, or anything else (network, server).
 */
export type GateError = "missingAccount" | "signedOut" | "deleting" | "other";

export function classifyGateError(e: unknown): GateError {
  if (!e || typeof e !== "object") return "other";
  const err = e as { name?: unknown; message?: unknown; data?: { code?: unknown } | null };
  if (err.name !== "TRPCClientError") return "other";
  const code = err.data?.code;
  if (code === "UNAUTHORIZED") return err.message === MISSING_ACCOUNT_MESSAGE ? "missingAccount" : "signedOut";
  if (code === "FORBIDDEN" && err.message === ACCOUNT_DELETION_PENDING) return "deleting";
  return "other";
}

/** A missing account is retried five times (the webhook may be late); a sign-out or deletion never; anything else once. */
export function gateRetry(failureCount: number, e: unknown): boolean {
  switch (classifyGateError(e)) {
    case "missingAccount":
      return failureCount < 5;
    case "signedOut":
    case "deleting":
      return false;
    default:
      return failureCount < 1;
  }
}

export function gateRetryDelay(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, 8000);
}

export type AuthSignalValue = "deleting" | "signedOut";

export type AuthSignal = {
  report(e: unknown): void;
  current(): AuthSignalValue | null;
  subscribe(fn: () => void): () => void;
  reset(): void;
};

/**
 * Every query and mutation error in the app reaches `report` through the cache `onError`. It keeps only a sign-out
 * or a deletion, and the first one wins until `reset`. One per `(app)` mount.
 */
export function createAuthSignal(): AuthSignal {
  let value: AuthSignalValue | null = null;
  const listeners = new Set<() => void>();
  return {
    report(e) {
      if (value !== null) return;
      const kind = classifyGateError(e);
      if (kind !== "deleting" && kind !== "signedOut") return;
      value = kind;
      listeners.forEach((l) => l());
    },
    current: () => value,
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    reset() {
      value = null;
    },
  };
}

export type GateHold = {
  /** Holds the gate on the app; the returned release counts once, however often it is called. */
  hold(): () => void;
  held(): boolean;
  subscribe(fn: () => void): () => void;
};

/**
 * The delete flow holds the gate while a deletion runs or is unfinished on this phone: the account's own
 * deletion makes background requests fail as deleting or signed out, and the gate mustn't swap the delete screen
 * (and the flow's retry) away under it. Listeners hear only when held changes.
 */
export function createGateHold(): GateHold {
  let count = 0;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  return {
    hold() {
      count += 1;
      if (count === 1) notify();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        count -= 1;
        if (count === 0) notify();
      };
    },
    held: () => count > 0,
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

export type GateView =
  | "loading"
  | "settingUp"
  | "offline"
  | "accountError"
  | "signedOut"
  | "deleting"
  | "error"
  | "onboarding"
  | "app";

/** What each non-app view says. */
export const GATE_COPY = {
  settingUp: "Setting up your account…",
  offline: "You're offline.",
  accountError: "Couldn't set up your account.",
  error: "Couldn't load your account.",
  deleting: "Finishing deleting your account…",
  signedOut: "Signing you out…",
} as const;

type OnboardingFlag = { needsOnboarding: boolean } | null | undefined;

/** Onboarding holds until a read says it isn't needed. */
export function stayOnOnboarding(data: OnboardingFlag): boolean {
  return data?.needsOnboarding !== false;
}

export type GateQuery = Pick<
  QueryObserverResult<OnboardingFlag, unknown>,
  "status" | "fetchStatus" | "data" | "error" | "failureReason"
>;

export function gateView(
  q: GateQuery,
  x: { latchedApp: boolean; signal: AuthSignalValue | null; held?: boolean },
): GateView {
  // The delete flow owns the screen until it settles (see `createGateHold`).
  if (x.held && x.latchedApp) return "app";
  if (x.signal) return x.signal;
  // A sign-out or deletion wins even over data from an earlier success.
  const failure = classifyGateError(q.error ?? q.failureReason);
  if (failure === "deleting" || failure === "signedOut") return failure;
  if (x.latchedApp) return "app";
  if (q.status === "success") return stayOnOnboarding(q.data) ? "onboarding" : "app";
  if (q.fetchStatus === "paused" && q.data === undefined) return "offline";
  if (q.status === "pending") return failure === "missingAccount" ? "settingUp" : "loading";
  return failure === "missingAccount" ? "accountError" : "error";
}
