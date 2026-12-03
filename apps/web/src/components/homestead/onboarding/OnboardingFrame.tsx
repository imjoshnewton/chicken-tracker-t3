"use client";

import type { FormEvent, ReactNode } from "react";
import { onboardingStepCopy, type OnboardingTotalItem } from "@flocknerd/shared";
import { OutlineButton, PrimaryButton } from "../ui/Buttons";
import { FieldError } from "../flock/fields";
import { OnboardingProgress } from "./OnboardingProgress";
import { TotalsStrip } from "./TotalsStrip";

/**
 * The template every onboarding step shares: progress, the question and running totals on the left, the step's
 * inputs on the right, then Back and the one yellow Continue. It remounts with each keyed step, so it never moves
 * focus itself; the persistent onboarding screen focuses `#onboarding-title` when the step changes.
 */
export function OnboardingFrame({
  step,
  flockName,
  totals,
  onBack,
  onContinue,
  busy,
  error,
  errorId,
  children,
}: {
  step: number;
  flockName: string | null;
  totals: OnboardingTotalItem[] | null;
  onBack: (() => void) | null;
  onContinue(): void;
  /** The step submitter's `locked()`: true while saving, and after a success until the step unmounts. */
  busy: boolean;
  error: string | null;
  errorId?: string;
  children: ReactNode;
}) {
  const copy = onboardingStepCopy(step, flockName);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    onContinue();
  }

  return (
    <main aria-labelledby="onboarding-title" className="flex min-w-0 justify-center px-4 py-6 wide:px-6 wide:py-10">
      <div className="flex w-full min-w-0 max-w-[920px] flex-col gap-7">
        <OnboardingProgress step={step} />
        <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-7">
          <div className="flex min-w-0 flex-wrap items-start gap-8">
            <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
              <h1
                id="onboarding-title"
                tabIndex={-1}
                className="min-w-0 break-words font-display text-[2rem] font-extrabold leading-9 text-hs-primary focus:outline-none wide:text-[2.75rem] wide:leading-[3rem]"
              >
                {copy.title}
              </h1>
              <p className="min-w-0 text-[0.9375rem] leading-[1.3125rem] text-hs-text-accent wide:text-[1.0625rem] wide:leading-[1.5625rem]">
                {copy.explanation}
              </p>
              {totals ? <TotalsStrip items={totals} /> : null}
            </div>
            <div className="flex min-w-0 flex-[1.3_1_380px] flex-col gap-2.5">{children}</div>
          </div>

          {error ? <FieldError id={errorId ?? "onboarding-error"}>{error}</FieldError> : null}

          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-hs-border pt-5">
            {copy.footnote ? <p className="min-w-0 text-[0.8125rem] text-hs-text-muted">{copy.footnote}</p> : null}
            <div className="ml-auto flex min-w-0 flex-wrap items-center gap-3">
              {onBack ? (
                <OutlineButton
                  type="button"
                  onClick={() => {
                    if (!busy) onBack();
                  }}
                  aria-disabled={busy || undefined}
                  aria-busy={busy || undefined}
                  className="min-h-[3.25rem] !px-6 !text-base"
                >
                  Back
                </OutlineButton>
              ) : null}
              <PrimaryButton
                type="submit"
                aria-disabled={busy || undefined}
                aria-busy={busy || undefined}
                className="!px-10"
              >
                {copy.continueLabel}
              </PrimaryButton>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}
