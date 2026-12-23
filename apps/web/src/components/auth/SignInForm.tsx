"use client";

import { type FormEvent, useRef, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useClerk, useSignIn } from "@clerk/nextjs";

import { createSubmitGuard } from "../../lib/screens/flock-forms";
import { FIELD_LABEL, FieldError, TEXT_INPUT } from "../homestead/flock/fields";
import { PrimaryButton } from "../homestead/ui/Buttons";
import { FOCUS_RING } from "../shell/NavPill";
import { getClerkErrorMessage } from "./clerk-errors";
import { SocialButtons } from "./SocialButtons";

export const AUTH_TITLE = "mb-2 font-display text-[2.25rem] font-extrabold leading-10 text-hs-primary";
export const AUTH_FOOTER = "text-sm text-hs-text-muted";
export const AUTH_LINK = `inline-flex min-h-11 items-center font-semibold text-hs-primary underline ${FOCUS_RING}`;
export const AUTH_FIELD = "flex min-w-0 flex-col gap-1.5";

export function SignInForm({ redirectUrl }: { redirectUrl: string }) {
  const router = useRouter();
  const { isLoaded, signIn } = useSignIn();
  const { setActive } = useClerk();
  const [guard] = useState(createSubmitGuard);
  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // A Google or Apple hand-off is under way: the email form waits.
  const [socialBusy, setSocialBusy] = useState(false);
  // Set once the session is active: the form stays busy until navigation unmounts it.
  const signedInRef = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isLoaded || guard.busy() || socialBusy || signedInRef.current) {
      return;
    }

    await guard.run(async () => {
      setError(null);
      setIsSubmitting(true);

      try {
        const result = await signIn.create({
          strategy: "password",
          identifier: emailAddress,
          password,
        });

        if (result.status !== "complete" || !result.createdSessionId) {
          setError("This sign-in flow needs an extra step that is not yet supported here.");
          return;
        }

        await setActive({
          session: result.createdSessionId,
          navigate: async () => {
            router.replace(redirectUrl);
          },
        });
        signedInRef.current = true;
      } catch (err) {
        setError(getClerkErrorMessage(err));
        // Both fields are marked invalid; focus goes to the first.
        emailRef.current?.focus();
      } finally {
        if (!signedInRef.current) setIsSubmitting(false);
      }
    });
  };

  const errorProps = error ? { "aria-describedby": "auth-error", "aria-invalid": true } : {};
  const unavailable = !isLoaded || isSubmitting || socialBusy;

  return (
    <>
      <h1 id="auth-title" className={AUTH_TITLE}>
        Sign in
      </h1>

      <SocialButtons mode="sign-in" redirectUrl={redirectUrl} disabled={isSubmitting} onBusyChange={setSocialBusy} />

      <form className="flex min-w-0 flex-col gap-3" onSubmit={(event) => void handleSubmit(event)}>
        <div className={AUTH_FIELD}>
          <label htmlFor="email" className={FIELD_LABEL}>
            Email address
          </label>
          <input
            ref={emailRef}
            id="email"
            type="email"
            autoComplete="email"
            className={TEXT_INPUT}
            value={emailAddress}
            onChange={(event) => setEmailAddress(event.target.value)}
            required
            {...errorProps}
          />
        </div>

        <div className={AUTH_FIELD}>
          <label htmlFor="password" className={FIELD_LABEL}>
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            className={TEXT_INPUT}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            {...errorProps}
          />
        </div>

        {error ? <FieldError id="auth-error">{error}</FieldError> : null}

        <PrimaryButton
          type="submit"
          className="mt-1 w-full"
          aria-disabled={unavailable || undefined}
          aria-busy={isSubmitting || undefined}
        >
          {isSubmitting ? "Signing in…" : "Sign in"}
        </PrimaryButton>
      </form>

      <p className={AUTH_FOOTER}>
        New to FlockNerd?{" "}
        <Link href="/auth/sign-up" className={AUTH_LINK}>
          Create an account
        </Link>
      </p>
    </>
  );
}
