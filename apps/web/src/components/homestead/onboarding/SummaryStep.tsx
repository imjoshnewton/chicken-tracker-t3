"use client";

import { useId, useState } from "react";
import { onboardingSummary, onboardingTotals } from "@flocknerd/shared";
import { finishOnboarding } from "../../../actions/onboarding.actions";
import { Card } from "../ui/Card";
import { FIELD_HINT } from "../flock/fields";
import { useToday } from "../ui/useToday";
import { OnboardingFrame } from "./OnboardingFrame";
import { useStepSubmitter, type StepProps } from "./useStepSubmitter";

type BreedRow = {
  name: string | null;
  breed: string | null;
  count: number;
  averageProduction: number;
  deleted?: boolean | null;
};

const FINISH_FAILED = "Couldn't finish setup. Try again.";
/** Where setup ends if the action names no path. */
const TODAY_PATH = "/app";

/** Step 5: what's ready (flock, breeds, first log), then the hand-off to Today. */
export function SummaryStep({
  context,
  onBack,
  flock,
  breeds,
}: StepProps & { flock: { name: string; type: string | null } | null; breeds: BreedRow[] }) {
  const id = useId();
  const step = useStepSubmitter(onBack);
  const [error, setError] = useState<string | null>(null);

  // Null until the browser's day is known.
  const today = useToday();
  const totals = today === null ? null : onboardingTotals(breeds, today).items;
  const rows = onboardingSummary({ flock, breeds, firstEggLog: context.firstEggLog });

  function onContinue() {
    if (step.locked) return;
    setError(null);
    let handoffPath = TODAY_PATH;
    step.submit(
      async () => {
        const result = await finishOnboarding();
        if (!result.success) return { ok: false };
        handoffPath = result.data.handoffPath || TODAY_PATH;
        return { ok: true };
      },
      // A full page load, so the app shell mounts fresh with the new flock. The submitter stays locked (Continue
      // and Back keep their busy look) until the page unloads.
      () => window.location.assign(handoffPath),
      () => setError(FINISH_FAILED),
    );
  }

  return (
    <OnboardingFrame
      step={5}
      flockName={flock?.name ?? null}
      totals={totals}
      onBack={step.back}
      onContinue={onContinue}
      busy={step.locked}
      error={error}
      errorId={`${id}-error`}
    >
      <Card>
        <dl className="flex min-w-0 flex-col">
          {rows.map((row, i) => (
            <div
              key={row.kind}
              className={`flex min-h-[3.25rem] min-w-0 items-baseline gap-4 py-2.5 ${
                i > 0 ? "border-t border-hs-divider" : ""
              }`}
            >
              <dt className="w-20 shrink-0 text-[0.8125rem] text-hs-text-accent">{row.label}</dt>
              <dd className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  title={row.kind === "flock" ? row.value : undefined}
                  className={`min-w-0 text-[0.9375rem] font-semibold tabular-nums text-hs-text ${
                    row.kind === "flock" ? "truncate" : "break-words"
                  }`}
                >
                  {row.value}
                </span>
                {row.detail ? <span className={`break-words ${FIELD_HINT}`}>{row.detail}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </OnboardingFrame>
  );
}
