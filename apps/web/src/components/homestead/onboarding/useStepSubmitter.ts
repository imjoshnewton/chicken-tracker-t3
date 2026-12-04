"use client";

import { useState } from "react";
import type { FlockOnboardingContext } from "@lib/onboarding";
import { STEP_SAVE_FAILED } from "@flocknerd/shared";
import { createStepSubmitter, type StepResult } from "../../../lib/screens/onboarding-screen";

/** What every onboarding step gets from the onboarding screen. */
export type StepProps = {
  context: FlockOnboardingContext;
  /** Go to the previous step; null on the first step. */
  onBack: (() => void) | null;
  /** The step saved: move on. */
  onDone(): void;
};

export { STEP_SAVE_FAILED };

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
    submit(send: () => Promise<StepResult>, onSuccess: () => void, onFailure: () => void) {
      if (submitter.locked()) return;
      void submitter.run(
        send,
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
