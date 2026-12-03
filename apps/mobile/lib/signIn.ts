/** Pure helpers for the Sign in and Sign up screens. */

export type AuthFlow = "apple" | "google" | "email";

export const AUTH_MESSAGES = {
  apple: "Couldn't sign in with Apple. Try again.",
  google: "Couldn't sign in with Google. Try again.",
  incomplete: "Couldn't finish creating your account. Try email instead.",
  email: "Enter your email address.",
  password: "Enter your password.",
  signIn: "Couldn't sign in. Check your email and password.",
  code: "Couldn't verify that code. Try again.",
} as const;

export type AuthFlowGuard = {
  /**
   * Runs `fn` unless another flow is running. The claim is taken synchronously, before
   * `fn` starts, and released in `finally`. `fn` covers the whole flow: authentication,
   * outcome handling, `setActive` and navigation. A rejection from `fn` is passed on.
   */
  run(flow: AuthFlow, fn: () => Promise<void>): Promise<"done" | "ignored">;
  busy(): AuthFlow | null;
};

/** One auth flow at a time: a second press while any flow (including its setActive) runs is ignored. */
export function createAuthFlowGuard(onChange: (f: AuthFlow | null) => void): AuthFlowGuard {
  let current: AuthFlow | null = null;
  return {
    busy: () => current,
    run(flow, fn) {
      if (current) return Promise.resolve("ignored" as const);
      current = flow;
      onChange(flow);
      const release = () => {
        current = null;
        onChange(null);
      };
      let pending: Promise<void>;
      try {
        pending = fn();
      } catch (e) {
        release();
        return Promise.reject(e);
      }
      return pending.then(
        () => {
          release();
          return "done" as const;
        },
        (e: unknown) => {
          release();
          throw e;
        },
      );
    },
  };
}

/** What Clerk's Apple and SSO flows hand back, reduced to what the outcome needs. */
export type SsoResult = {
  createdSessionId: string | null;
  signUp?: { status?: string | null } | null;
};

export type SsoOutcome = "signedIn" | "incomplete" | "cancelled";

export function ssoOutcome(r: SsoResult): SsoOutcome {
  if (r.createdSessionId) return "signedIn";
  if (r.signUp?.status === "missing_requirements") return "incomplete";
  return "cancelled";
}

/** A provider hook's raw result: Clerk 2.19.22 hands back the shared `client.signUp`, even on cancel. */
export type ProviderResult = {
  createdSessionId: string | null;
  signUp?: { id?: string | null; status?: string | null } | null;
  /** Present for the browser (SSO) flow; anything but "success" means it was cancelled or dismissed. */
  authSessionResult?: { type: string } | null;
};

/**
 * Keeps only what this flow produced. The sign-up counts only if this flow created it
 * (its id differs from the one before the flow started), so a cancel after an abandoned
 * email sign-up stays a cancel.
 */
export function flowResult(r: ProviderResult, signUpIdBefore: string | null | undefined): SsoResult {
  if (r.createdSessionId) return { createdSessionId: r.createdSessionId };
  if (r.authSessionResult !== undefined && r.authSessionResult?.type !== "success") {
    return { createdSessionId: null };
  }
  const id = r.signUp?.id ?? null;
  const ours = id !== null && id !== (signUpIdBefore ?? null);
  return { createdSessionId: null, signUp: ours ? r.signUp : null };
}

export type SessionDeps = {
  setActive(id: string): Promise<void>;
  navigate(): void;
  toast(m: string): void;
};

/** Finishes a provider flow: signedIn → setActive then navigate; incomplete → toast; cancelled → nothing. */
export async function completeSession(r: SsoResult, deps: SessionDeps, failure: string): Promise<void> {
  try {
    const outcome = ssoOutcome(r);
    if (outcome === "signedIn") {
      await deps.setActive(r.createdSessionId as string);
      deps.navigate();
    } else if (outcome === "incomplete") {
      deps.toast(AUTH_MESSAGES.incomplete);
    }
  } catch {
    deps.toast(failure);
  }
}

/** The sign-up code step's own copy: a way to get a new code, and a way back to change the email. */
export const CODE_STEP_COPY = {
  resend: "Resend code",
  resent: "We sent a new code.",
  resendFailed: "Couldn't send a new code. Try again.",
  changeEmail: "Use a different email",
  changeEmailLabel: "Use a different email address",
} as const;

/** How long after a code is sent before another can be asked for. */
export const RESEND_COOLDOWN_MS = 30_000;

/** Whole seconds until a new code may be sent (`sentAt` is when the last one was), never negative. */
export function resendSecondsLeft(sentAt: number | null, now: number, cooldownMs = RESEND_COOLDOWN_MS): number {
  if (sentAt === null) return 0;
  return Math.max(0, Math.ceil((sentAt + cooldownMs - now) / 1000));
}

/** The resend button's text, spoken label and state for the seconds left. */
export function resendButton(secondsLeft: number): { label: string; accessibilityLabel: string; disabled: boolean } {
  if (secondsLeft <= 0) {
    return { label: CODE_STEP_COPY.resend, accessibilityLabel: CODE_STEP_COPY.resend, disabled: false };
  }
  return {
    label: `${CODE_STEP_COPY.resend} in ${secondsLeft} s`,
    accessibilityLabel: `${CODE_STEP_COPY.resend}, available in ${secondsLeft} ${secondsLeft === 1 ? "second" : "seconds"}`,
    disabled: true,
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(text: string): boolean {
  return EMAIL.test(text.trim());
}

/** The form field (Clerk `meta.paramName`) a Clerk API error is about, if any. */
export function clerkErrorField(e: unknown): string | null {
  if (e && typeof e === "object" && "errors" in e && Array.isArray((e as { errors: unknown }).errors)) {
    const first = (e as { errors: { meta?: { paramName?: unknown } }[] }).errors[0];
    const name = first?.meta?.paramName;
    if (typeof name === "string" && name) return name;
  }
  return null;
}

/** A Clerk API error's first message (long form preferred); anything else gets the fallback. */
export function clerkErrorMessage(e: unknown, fallback: string): string {
  if (e && typeof e === "object" && "errors" in e && Array.isArray((e as { errors: unknown }).errors)) {
    const first = (e as { errors: { longMessage?: unknown; message?: unknown }[] }).errors[0];
    if (first && typeof first.longMessage === "string" && first.longMessage) return first.longMessage;
    if (first && typeof first.message === "string" && first.message) return first.message;
  }
  return fallback;
}
