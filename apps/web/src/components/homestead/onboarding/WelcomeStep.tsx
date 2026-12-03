"use client";

import { useId, useState } from "react";
import { PRIMARY_GOAL_OPTIONS, SETUP_INTENT_OPTIONS } from "@flocknerd/shared";
import type { FlockOnboardingContext } from "@lib/onboarding";
import { saveWelcomeSetup } from "../../../actions/onboarding.actions";
import { createStepSubmitter } from "../../../lib/screens/onboarding-screen";
import { ChoiceGroup } from "./ChoiceGroup";
import { OnboardingFrame } from "./OnboardingFrame";

/** What every onboarding step gets from the onboarding screen. */
export type StepProps = {
  context: FlockOnboardingContext;
  /** Go to the previous step; null on the first step. */
  onBack: (() => void) | null;
  /** The step saved: move on. */
  onDone(): void;
};

type SetupIntent = (typeof SETUP_INTENT_OPTIONS)[number]["value"];
type PrimaryGoal = (typeof PRIMARY_GOAL_OPTIONS)[number]["value"];

export const STEP_SAVE_FAILED = "Couldn't save this step. Try again.";

/**
 * A step's submitter, plus a state tick so `locked()` (a closure, not React state) re-renders the frame's busy look
 * on each transition. Back only runs while unlocked.
 */
export function useStepSubmitter(onBack: (() => void) | null) {
  const [submitter] = useState(createStepSubmitter);
  const [, setTick] = useState(0);
  const rerender = () => setTick((t) => t + 1);
  return {
    locked: submitter.locked(),
    back: onBack
      ? () => {
          if (!submitter.locked()) onBack();
        }
      : null,
    /** Starts a save (no-op while locked) and re-renders once it has locked, and again when it settles. */
    submit(send: () => Promise<{ ok: boolean }>, onSuccess: () => void, onFailure: () => void) {
      if (submitter.locked()) return;
      void submitter.run(
        async () => ((await send()).ok ? { ok: true } : { ok: false }),
        () => {
          rerender();
          onSuccess();
        },
        () => {
          rerender();
          onFailure();
        },
      );
      rerender();
    },
  };
}

/** Step 1: two quick questions as chip radios. */
export function WelcomeStep({ context, onBack, onDone }: StepProps) {
  const id = useId();
  const step = useStepSubmitter(onBack);
  const [setupIntent, setSetupIntent] = useState<SetupIntent>(
    () => context.welcome?.setupIntent ?? SETUP_INTENT_OPTIONS[0].value,
  );
  const [primaryGoal, setPrimaryGoal] = useState<PrimaryGoal>(
    () => context.welcome?.primaryGoal ?? PRIMARY_GOAL_OPTIONS[0].value,
  );
  const [error, setError] = useState<string | null>(null);

  function onContinue() {
    setError(null);
    step.submit(
      async () => ({ ok: (await saveWelcomeSetup({ setupIntent, primaryGoal })).success }),
      onDone,
      () => setError(STEP_SAVE_FAILED),
    );
  }

  return (
    <OnboardingFrame
      step={1}
      flockName={null}
      totals={null}
      onBack={step.back}
      onContinue={onContinue}
      busy={step.locked}
      error={error}
      errorId={`${id}-error`}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <ChoiceGroup
          legend="How are you starting?"
          name={`${id}-intent`}
          options={SETUP_INTENT_OPTIONS}
          value={setupIntent}
          onChange={(v) => {
            setSetupIntent(v);
            setError(null);
          }}
        />
        <ChoiceGroup
          legend="What matters most first?"
          name={`${id}-goal`}
          options={PRIMARY_GOAL_OPTIONS}
          value={primaryGoal}
          onChange={(v) => {
            setPrimaryGoal(v);
            setError(null);
          }}
        />
      </div>
    </OnboardingFrame>
  );
}
