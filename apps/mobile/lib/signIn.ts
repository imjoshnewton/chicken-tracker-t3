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

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(text: string): boolean {
  return EMAIL.test(text.trim());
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
