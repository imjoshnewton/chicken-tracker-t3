import type { Metadata } from "next";

import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";

import { noIndex } from "@lib/seo";
import { AuthShell } from "@components/auth/AuthShell";
import { AUTH_TITLE } from "@components/auth/SignInForm";

export const metadata: Metadata = {
  title: "Signing in",
  robots: noIndex,
};

/**
 * Google and Apple send people back here. Clerk finishes the sign-in, or the sign-up for someone new (moving a
 * sign-in to a sign-up when there's no account yet), then sends them on: to the URL the button asked for, else
 * /app, whose onboarding guard catches new accounts.
 *
 * No continueSignUpUrl: Clerk production requires only email and password, Clerk skips the password for provider
 * sign-ups, and Google and Apple both return an email, so a provider sign-up can't come back with missing
 * requirements. If Clerk ever requires another field (a username, legal consent), add a continue step here.
 */
export default function SsoCallbackPage() {
  return (
    <AuthShell>
      <h1 id="auth-title" className={AUTH_TITLE}>
        Signing you in…
      </h1>
      <AuthenticateWithRedirectCallback
        signInUrl="/auth/sign-in"
        signUpUrl="/auth/sign-up"
        signInFallbackRedirectUrl="/app"
        signUpFallbackRedirectUrl="/app/onboarding"
      />
      {/* Clerk's bot protection draws its check here when the return creates a new account. */}
      <div id="clerk-captcha" />
    </AuthShell>
  );
}
