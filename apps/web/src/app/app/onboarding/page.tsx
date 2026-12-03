import { currentUsr } from "@lib/auth";
import type { Breed, Flock } from "@lib/db/schema-postgres";
import { normalizeFlockOnboardingContext } from "@lib/onboarding";
import { clampOnboardingStep } from "@flocknerd/shared";
import * as flocksService from "../../../services/flocks.service";
import * as onboardingService from "../../../services/onboarding.service";
import { OnboardingScreen } from "../../../components/homestead/onboarding/OnboardingScreen";

export const metadata = {
  title: "FlockNerd - Onboarding",
  description: "Set up your flock tracking workspace",
};

export const runtime = "nodejs";

export default async function OnboardingPage(props: any) {
  const user = await currentUsr();
  const searchParams = await props.searchParams;
  const requestedStep = Number(searchParams?.step ?? Number.NaN);
  const onboardingState = await onboardingService.getOnboardingState(user.id);
  const unlockedStep = clampOnboardingStep(onboardingState.onboardingCurrentStep ?? 1);
  // A fractional `?step` truncates; a non-numeric or infinite one resumes at the unlocked step.
  const currentStep = Number.isFinite(requestedStep)
    ? clampOnboardingStep(Math.min(requestedStep, unlockedStep))
    : unlockedStep;
  const context = normalizeFlockOnboardingContext(onboardingState.onboardingContext);
  // The saved/default flock may predate ownership checks: show it only if it
  // is the user's own (a foreign or deleted flock counts as none).
  const flockId = await onboardingService.findOwnedFlockId(
    user.id,
    context.flock?.flockId,
    onboardingState.defaultFlock,
  );

  let summaryFlock: (Flock & { breeds: Breed[] }) | null = null;

  if (flockId) {
    summaryFlock = (await flocksService.getFlockById(flockId)) as
      | (Flock & { breeds: Breed[] })
      | null;
  }

  return (
    <OnboardingScreen
      currentStep={currentStep}
      unlockedStep={unlockedStep}
      context={context}
      summaryFlock={summaryFlock}
    />
  );
}
