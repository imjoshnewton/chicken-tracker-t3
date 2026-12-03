"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { Breed, Flock } from "@lib/db/schema-postgres";
import type { FlockOnboardingContext } from "@lib/onboarding";
import { shouldFocusHeading, summaryFlockView } from "../../../lib/screens/onboarding-screen";
import { BreedGroupsStep } from "./BreedGroupsStep";
import { FirstEggLogStep } from "./FirstEggLogStep";
import { FirstFlockStep } from "./FirstFlockStep";
import { SummaryStep } from "./SummaryStep";
import { WelcomeStep } from "./WelcomeStep";

type SummaryFlock = (Flock & { breeds: Breed[] }) | null;

/**
 * The onboarding route's client screen. It stays mounted while `?step` changes (Next keys the page segment without
 * its search params, and nothing here keys on the step), so it can remember the step it last showed and move focus
 * to the new step's heading on Continue, Back and browser history, never on first entry. Only the step below it is
 * keyed, so each step starts from its saved context with a fresh submitter.
 */
export function OnboardingScreen({
  currentStep,
  context,
  summaryFlock,
}: {
  currentStep: number;
  /** The furthest step saved; the page already clamps `currentStep` to it. */
  unlockedStep: number;
  context: FlockOnboardingContext;
  summaryFlock: SummaryFlock;
}) {
  const router = useRouter();
  const previousStep = useRef<number | null>(null);

  // After the keyed step has committed (its effects run first), so `#onboarding-title` is the new step's heading.
  useEffect(() => {
    if (shouldFocusHeading(previousStep.current, currentStep)) {
      document.getElementById("onboarding-title")?.focus();
    }
    previousStep.current = currentStep;
  }, [currentStep]);

  // The page is dynamic (it reads the session and `?step`) and the router keeps no dynamic cache, so the push alone
  // fetches the step's fresh server props; each step's save action also revalidates the route.
  const goToStep = (n: number) => {
    router.push(`/app/onboarding?step=${n}`);
  };

  const flock = summaryFlockView(
    summaryFlock ? { name: summaryFlock.name, type: summaryFlock.type ?? null } : null,
    context.flock,
  );
  const flockName = flock?.name ?? null;
  // The schema's `Breed` marks these optional; the steps take explicit nulls.
  const breeds = (summaryFlock?.breeds ?? []).map((b) => ({
    id: b.id,
    name: b.name ?? null,
    breed: b.breed ?? null,
    description: b.description ?? null,
    count: b.count,
    averageProduction: b.averageProduction,
    deleted: b.deleted ?? null,
  }));
  const onBack = currentStep === 1 ? null : () => goToStep(currentStep - 1);
  const onDone = () => goToStep(currentStep + 1);
  const stepProps = { context, onBack, onDone };

  switch (currentStep) {
    case 2:
      return <FirstFlockStep key={currentStep} {...stepProps} />;
    case 3:
      return <BreedGroupsStep key={currentStep} {...stepProps} flockName={flockName} flockBreeds={breeds} />;
    case 4:
      return <FirstEggLogStep key={currentStep} {...stepProps} flockName={flockName} breeds={breeds} />;
    case 5:
      return <SummaryStep key={currentStep} {...stepProps} flock={flock} breeds={breeds} />;
    // Step 1, and anything the page failed to clamp: never the summary (its Continue finishes onboarding).
    default:
      return <WelcomeStep key={currentStep} {...stepProps} />;
  }
}
