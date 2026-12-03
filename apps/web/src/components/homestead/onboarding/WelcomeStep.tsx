"use client";

import { useId, useState } from "react";
import { PRIMARY_GOAL_OPTIONS, SETUP_INTENT_OPTIONS } from "@flocknerd/shared";
import { saveWelcomeSetup } from "../../../actions/onboarding.actions";
import { ChoiceGroup } from "./ChoiceGroup";
import { OnboardingFrame } from "./OnboardingFrame";
import { STEP_SAVE_FAILED, useStepSubmitter, type StepProps } from "./useStepSubmitter";

type SetupIntent = (typeof SETUP_INTENT_OPTIONS)[number]["value"];
type PrimaryGoal = (typeof PRIMARY_GOAL_OPTIONS)[number]["value"];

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
      async () => ((await saveWelcomeSetup({ setupIntent, primaryGoal })).success ? { ok: true } : { ok: false }),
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
