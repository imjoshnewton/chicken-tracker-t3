import { ONBOARDING_STEP_COUNT, onboardingStepCopy } from "@flocknerd/shared";
import { Redirect } from "expo-router";
import { useEffect, useRef, type ReactNode } from "react";

import { BreedsStep } from "../../components/onboarding/BreedsStep";
import { EggLogStep } from "../../components/onboarding/EggLogStep";
import { FlockStep } from "../../components/onboarding/FlockStep";
import { OnboardingFrame, type OnboardingFrameHandle } from "../../components/onboarding/OnboardingFrame";
import { SummaryStep } from "../../components/onboarding/SummaryStep";
import { WelcomeStep, type RenderStepFrame } from "../../components/onboarding/WelcomeStep";
import { GateViews, useGateSignOut, useGateState } from "../../components/shell/OnboardingGate";
import { useOnboardingFlow } from "../../hooks/useOnboardingFlow";
import { fetchOnboardingState } from "../../lib/freshQuery";
import { showErrorToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";

/**
 * Onboarding. The flow (kept here, above the step content) owns navigation and every save; while it holds the
 * content (a save or recovery in flight, or a save that landed but couldn't move on) the step stays on screen
 * whatever the gate's query is doing. Otherwise the gate's read decides whether to stay.
 */
export default function OnboardingScreen() {
  const { query, view } = useGateState(false);
  const { signOut, signingOut } = useGateSignOut();
  const frame = useRef<OnboardingFrameHandle>(null);
  // Captured once: the fresh reads go through the same utils for the life of the route.
  const utilsNow = trpc.useUtils();
  const utils = useRef(utilsNow).current;
  const resetFlock = trpc.onboarding.resetFlock.useMutation();
  const { flow, state } = useOnboardingFlow({
    fetchState: () => fetchOnboardingState(utils),
    resetFlock: () => resetFlock.mutateAsync(),
    toast: showErrorToast,
  });

  // The first read sets where the person picks up (and recovers a missing flock).
  const data = query.data;
  useEffect(() => {
    if (data && !flow.state().nav) flow.load(data);
  }, [data, flow]);

  // Focus moves to the new title when the step changes, never on first entry.
  const shownStep = state.nav?.screenStep ?? null;
  const previousStep = useRef<number | null>(null);
  useEffect(() => {
    if (shownStep === null) return;
    if (previousStep.current !== null && previousStep.current !== shownStep) frame.current?.focusTitle();
    previousStep.current = shownStep;
  }, [shownStep]);

  // Once the hand-off ran, the summary's own navigation owns leaving: no second replace from here.
  const handedOff = state.nav?.screenStep === ONBOARDING_STEP_COUNT && state.phase === "done";
  if (handedOff) return <GateViews view="loading" onRetry={() => void query.refetch()} />;
  if (!state.holdContent) {
    if (view === "app") return <Redirect href="/(app)/(tabs)" />;
    if (view !== "onboarding") return <GateViews view={view} onRetry={() => void query.refetch()} />;
    if (state.recoveryFailed) return <GateViews view="error" onRetry={() => void flow.retryRecovery()} />;
  }
  if (!state.nav || !data) return <GateViews view="loading" onRetry={() => void query.refetch()} />;

  const step = state.nav.screenStep;
  const copy = onboardingStepCopy(step, data.flock?.name ?? null);

  const renderFrame: RenderStepFrame = (content: ReactNode, onContinue: () => void, totals?: ReactNode) => (
    <OnboardingFrame
      ref={frame}
      step={step}
      title={copy.title}
      explanation={copy.explanation}
      footnote={copy.footnote}
      continueLabel={copy.continueLabel}
      onBack={() => flow.back()}
      onSignOut={() => void signOut()}
      onContinue={onContinue}
      busy={state.busy || signingOut}
      backDisabled={state.backDisabled}
      error={state.error}
      totals={totals}
    >
      {content}
    </OnboardingFrame>
  );

  if (step === 1) return <WelcomeStep key="welcome" context={data.context} flow={flow} renderFrame={renderFrame} />;
  if (step === 2) return <FlockStep key="flock" context={data.context} flow={flow} renderFrame={renderFrame} />;
  if (step === 3) {
    return (
      <BreedsStep
        key="breeds"
        context={data.context}
        flock={data.flock}
        flockName={data.flock?.name ?? null}
        flow={flow}
        renderFrame={renderFrame}
      />
    );
  }

  const breeds = data.flock?.breeds ?? [];
  if (step === 4) {
    return <EggLogStep key="eggs" context={data.context} breeds={breeds} flow={flow} renderFrame={renderFrame} />;
  }
  return (
    <SummaryStep
      key="summary"
      context={data.context}
      flock={data.flock}
      breeds={breeds}
      flow={flow}
      renderFrame={renderFrame}
    />
  );
}
