"use client";

import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useClerk, useSignUp } from "@clerk/nextjs";

import { createSubmitGuard } from "../../lib/screens/flock-forms";
import { FIELD_HINT, FIELD_LABEL, FieldError, TEXT_INPUT } from "../homestead/flock/fields";
import { ARIA_DISABLED, PrimaryButton } from "../homestead/ui/Buttons";
import { COLOR_TRANSITION, FOCUS_RING } from "../shell/NavPill";
import { getClerkErrorMessage } from "./clerk-errors";
import { AUTH_FIELD, AUTH_FOOTER, AUTH_LINK, AUTH_TITLE } from "./SignInForm";
import { SocialButtons } from "./SocialButtons";

type VerificationState = "details" | "verify-email";

export function SignUpForm({ redirectUrl }: { redirectUrl: string }) {
  const router = useRouter();
  const { isLoaded, signUp } = useSignUp();
  const { setActive } = useClerk();
  const [submitGuard] = useState(createSubmitGuard);
  const [resendGuard] = useState(createSubmitGuard);
  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [step, setStep] = useState<VerificationState>("details");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // A Google or Apple hand-off is under way: the email form waits.
  const [socialBusy, setSocialBusy] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
  // Set once the session is active: the form stays busy until navigation unmounts it.
  const signedInRef = useRef(false);

  const fullNamePreview = useMemo(() => {
    return [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
  }, [firstName, lastName]);

  // The code field takes focus when the verify step appears.
  useEffect(() => {
    if (step === "verify-email") codeRef.current?.focus();
  }, [step]);

  const completeSignUp = async (sessionId: string | null) => {
    if (!sessionId) {
      setError("Account created, but no active session was returned.");
      return;
    }

    await setActive({
      session: sessionId,
      navigate: async () => {
        router.replace(redirectUrl);
      },
    });
    signedInRef.current = true;
  };

  const handleCreateAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isLoaded || submitGuard.busy() || socialBusy || signedInRef.current) {
      return;
    }

    await submitGuard.run(async () => {
      setError(null);
      setIsSubmitting(true);

      try {
        const result = await signUp.create({
          emailAddress,
          password,
          firstName: firstName.trim() || undefined,
          lastName: lastName.trim() || undefined,
        });

        if (result.status === "complete") {
          await completeSignUp(result.createdSessionId);
          return;
        }

        await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
        setStep("verify-email");
      } catch (err) {
        setError(getClerkErrorMessage(err));
      } finally {
        if (!signedInRef.current) setIsSubmitting(false);
      }
    });
  };

  const handleVerifyEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isLoaded || submitGuard.busy() || signedInRef.current) {
      return;
    }

    await submitGuard.run(async () => {
      setError(null);
      setIsSubmitting(true);

      try {
        const result = await signUp.attemptEmailAddressVerification({
          code: verificationCode,
        });

        if (result.status !== "complete") {
          setError("Verification is not complete yet. Double-check the code and try again.");
          return;
        }

        await completeSignUp(result.createdSessionId);
      } catch (err) {
        setError(getClerkErrorMessage(err));
      } finally {
        if (!signedInRef.current) setIsSubmitting(false);
      }
    });
  };

  const handleResend = async () => {
    if (!isLoaded || resendGuard.busy() || signedInRef.current) {
      return;
    }

    await resendGuard.run(async () => {
      setError(null);
      setIsResending(true);

      try {
        await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      } catch (err) {
        setError(getClerkErrorMessage(err));
      } finally {
        setIsResending(false);
      }
    });
  };

  const errorProps = error ? { "aria-describedby": "auth-error", "aria-invalid": true } : {};
  const errorMessage = error ? <FieldError id="auth-error">{error}</FieldError> : null;
  const unavailable = !isLoaded || isSubmitting || socialBusy;

  return (
    <>
      {step === "details" ? (
        <>
          <h1 id="auth-title" className={AUTH_TITLE}>
            Create your account
          </h1>

          <SocialButtons mode="sign-up" redirectUrl={redirectUrl} disabled={isSubmitting} onBusyChange={setSocialBusy} />

          <form className="flex min-w-0 flex-col gap-3" onSubmit={(event) => void handleCreateAccount(event)}>
            <div className="flex min-w-0 flex-wrap gap-3">
              <div className={`${AUTH_FIELD} flex-[1_1_160px]`}>
                <label htmlFor="firstName" className={FIELD_LABEL}>
                  First name
                </label>
                <input
                  id="firstName"
                  autoComplete="given-name"
                  className={TEXT_INPUT}
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                />
              </div>
              <div className={`${AUTH_FIELD} flex-[1_1_160px]`}>
                <label htmlFor="lastName" className={FIELD_LABEL}>
                  Last name
                </label>
                <input
                  id="lastName"
                  autoComplete="family-name"
                  className={TEXT_INPUT}
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                />
              </div>
            </div>

            <div className={AUTH_FIELD}>
              <label htmlFor="email" className={FIELD_LABEL}>
                Email address
              </label>
              <input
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
                autoComplete="new-password"
                className={TEXT_INPUT}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                {...errorProps}
              />
            </div>

            <p className={FIELD_HINT}>
              {fullNamePreview
                ? `This account will be created for ${fullNamePreview}.`
                : "You can add your name now or update it later in account settings."}
            </p>

            {errorMessage}

            <PrimaryButton
              type="submit"
              className="mt-1 w-full"
              aria-disabled={unavailable || undefined}
              aria-busy={isSubmitting || undefined}
            >
              {isSubmitting ? "Creating account…" : "Create account"}
            </PrimaryButton>
          </form>
        </>
      ) : (
        <>
          <h1 id="auth-title" className={AUTH_TITLE}>
            Check your email
          </h1>

          <form className="flex min-w-0 flex-col gap-3" onSubmit={(event) => void handleVerifyEmail(event)}>
            <p className={`${FIELD_HINT} break-words`}>
              Enter the code we sent to <span className="font-semibold">{emailAddress}</span>.
            </p>

            <div className={AUTH_FIELD}>
              <label htmlFor="verificationCode" className={FIELD_LABEL}>
                Code
              </label>
              <input
                ref={codeRef}
                id="verificationCode"
                inputMode="numeric"
                autoComplete="one-time-code"
                className={TEXT_INPUT}
                value={verificationCode}
                onChange={(event) => setVerificationCode(event.target.value)}
                required
                {...errorProps}
              />
            </div>

            {errorMessage}

            <PrimaryButton
              type="submit"
              className="mt-1 w-full"
              aria-disabled={unavailable || undefined}
              aria-busy={isSubmitting || undefined}
            >
              {isSubmitting ? "Verifying…" : "Verify and continue"}
            </PrimaryButton>

            <button
              type="button"
              className={`inline-flex min-h-11 items-center self-start rounded-md text-sm font-semibold text-hs-primary underline ${FOCUS_RING} ${ARIA_DISABLED} ${COLOR_TRANSITION}`}
              aria-disabled={!isLoaded || isResending || undefined}
              aria-busy={isResending || undefined}
              onClick={() => void handleResend()}
            >
              Send a new code
            </button>
          </form>
        </>
      )}

      <p className={AUTH_FOOTER}>
        Already have an account?{" "}
        <Link href="/auth/sign-in" className={AUTH_LINK}>
          Sign in
        </Link>
      </p>
    </>
  );
}
