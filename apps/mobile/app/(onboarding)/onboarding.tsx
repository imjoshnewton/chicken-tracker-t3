import { ONBOARDING_STEP_COUNT, onboardingStepCopy } from "@flocknerd/shared";
import { Redirect } from "expo-router";
import { useEffect, useRef, type ReactNode } from "react";
import { StyleSheet, Text } from "react-native";

import { BreedsStep } from "../../components/onboarding/BreedsStep";
import { FlockStep } from "../../components/onboarding/FlockStep";
import { OnboardingFrame, type OnboardingFrameHandle } from "../../components/onboarding/OnboardingFrame";
import { WelcomeStep, type RenderStepFrame } from "../../components/onboarding/WelcomeStep";
import { GateViews, useGateSignOut, useGateState } from "../../components/shell/OnboardingGate";
import { useOnboardingFlow } from "../../hooks/useOnboardingFlow";
import { fetchOnboardingState } from "../../lib/freshQuery";
import { showErrorToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";
import { useTheme } from "../../providers/ThemeProvider";

/**
 * Onboarding. The flow (kept here, above the step content) owns navigation and every save; while it holds the
 * content (a save or recovery in flight, or a save that landed but couldn't move on) the step stays on screen
 * whatever the gate's query is doing. Otherwise the gate's read decides whether to stay.
 */
export default function OnboardingScreen() {
  const { colors, type } = useTheme();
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

  // Steps 4–5 are still placeholders: Continue moves on through the flow without a write.
  return renderFrame(
    <Text style={[type.body, styles.placeholder, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
      {`Step ${step} of ${ONBOARDING_STEP_COUNT}`}
    </Text>,
    () => {
      if (step >= ONBOARDING_STEP_COUNT) return;
      void flow.submit(() => Promise.resolve({ unlockedStep: step }));
    },
  );
}

const styles = StyleSheet.create({
  placeholder: { paddingVertical: 12 },
});
