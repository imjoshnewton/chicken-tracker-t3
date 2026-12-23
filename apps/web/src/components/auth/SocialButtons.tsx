"use client";

import { useState } from "react";

import { useSignIn, useSignUp } from "@clerk/nextjs";

import { FieldError } from "../homestead/flock/fields";
import { OUTLINE_PILL_BASE } from "../homestead/ui/Buttons";
import { FOCUS_RING } from "../shell/NavPill";
import { getClerkErrorMessage } from "./clerk-errors";

type OAuthStrategy = "oauth_apple" | "oauth_google";

/** Where Google and Apple send people back to; the page there finishes the sign-in or sign-up. */
export const SSO_CALLBACK_PATH = "/auth/sso-callback";

/** Same order and labels as the iPhone app's Sign in screen. */
export const PROVIDERS: { strategy: OAuthStrategy; label: string }[] = [
  { strategy: "oauth_apple", label: "Continue with Apple" },
  { strategy: "oauth_google", label: "Continue with Google" },
];

const PROVIDER_BUTTON = `${OUTLINE_PILL_BASE} min-h-[3.25rem] w-full text-base text-hs-text ${FOCUS_RING}`;

function AppleLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
      <path d="M16.37 12.75c-.02-2.13 1.74-3.15 1.82-3.2-.99-1.45-2.54-1.65-3.09-1.67-1.31-.13-2.57.78-3.23.78-.67 0-1.7-.76-2.79-.74-1.43.02-2.76.84-3.5 2.12-1.5 2.6-.38 6.44 1.07 8.55.71 1.03 1.56 2.19 2.67 2.15 1.07-.04 1.48-.69 2.77-.69 1.29 0 1.66.69 2.79.67 1.15-.02 1.88-1.05 2.58-2.09.82-1.2 1.15-2.36 1.17-2.42-.03-.01-2.24-.86-2.26-3.46ZM14.25 6.5c.59-.72.99-1.71.88-2.7-.85.03-1.88.57-2.49 1.28-.55.63-1.03 1.65-.9 2.62.95.07 1.92-.48 2.51-1.2Z" />
    </svg>
  );
}

function GoogleLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4.01-3.1Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77Z" />
    </svg>
  );
}

/**
 * Continue with Apple and Continue with Google, then the "or use email" divider. Each button hands off to the
 * provider; on the way back `SSO_CALLBACK_PATH` finishes the flow and sends the person to `redirectUrl`. A new
 * person who starts on Sign in is moved to sign-up by Clerk, and the app's onboarding guard takes it from there.
 */
export function SocialButtons({
  mode,
  redirectUrl,
  disabled = false,
  onBusyChange,
}: {
  mode: "sign-in" | "sign-up";
  redirectUrl: string;
  /** The email form is submitting: one attempt at a time on the shared Clerk sign-in or sign-up. */
  disabled?: boolean;
  /** Tells the form a provider hand-off is under way, so it holds its own submit. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const signInState = useSignIn();
  const signUpState = useSignUp();
  const [busy, setBusy] = useState<OAuthStrategy | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resource = mode === "sign-in" ? signInState.signIn : signUpState.signUp;
  const isLoaded = mode === "sign-in" ? signInState.isLoaded : signUpState.isLoaded;

  const start = async (strategy: OAuthStrategy) => {
    if (!isLoaded || !resource || busy || disabled) return;
    setBusy(strategy);
    onBusyChange?.(true);
    setError(null);
    try {
      await resource.authenticateWithRedirect({
        strategy,
        redirectUrl: SSO_CALLBACK_PATH,
        redirectUrlComplete: redirectUrl,
      });
      // The browser is leaving for the provider; stay busy until it does.
    } catch (err) {
      setError(getClerkErrorMessage(err));
      setBusy(null);
      onBusyChange?.(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {PROVIDERS.map(({ strategy, label }) => (
        <button
          key={strategy}
          type="button"
          className={PROVIDER_BUTTON}
          aria-disabled={!isLoaded || busy !== null || disabled || undefined}
          aria-busy={busy === strategy || undefined}
          aria-describedby={error ? "social-error" : undefined}
          onClick={() => void start(strategy)}
        >
          {strategy === "oauth_apple" ? <AppleLogo /> : <GoogleLogo />}
          {label}
        </button>
      ))}
      {error ? <FieldError id="social-error">{error}</FieldError> : null}
      {/* Clerk's bot protection draws its check here for sign-ups started on this page, by email or provider. */}
      {mode === "sign-up" ? <div id="clerk-captcha" /> : null}
      <div className="flex items-center gap-3 py-1 text-sm text-hs-text-muted">
        <span aria-hidden="true" className="h-px flex-1 bg-hs-border" />
        or use email
        <span aria-hidden="true" className="h-px flex-1 bg-hs-border" />
      </div>
    </div>
  );
}
