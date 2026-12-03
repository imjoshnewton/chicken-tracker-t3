import { ONBOARDING_STEP_COUNT, clampOnboardingStep, onboardingStepCopy } from "@flocknerd/shared";
import { Redirect } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text } from "react-native";

import { OnboardingFrame, type OnboardingFrameHandle } from "../../components/onboarding/OnboardingFrame";
import { GateViews, useGateSignOut, useGateState } from "../../components/shell/OnboardingGate";
import { useTheme } from "../../providers/ThemeProvider";

type Steps = { screenStep: number; unlockedStep: number };

/**
 * Onboarding: the gate's own read decides whether to stay. Until the steps are built, each step is a placeholder
 * whose Continue moves on without a write.
 */
export default function OnboardingScreen() {
  const { colors, type } = useTheme();
  const { query, view } = useGateState(false);
  const { signOut, signingOut } = useGateSignOut();
  const frame = useRef<OnboardingFrameHandle>(null);
  const [steps, setSteps] = useState<Steps | null>(null);

  // The first read sets where the person picks up; later reads only raise the ceiling.
  const serverStep = query.data ? clampOnboardingStep(query.data.unlockedStep) : null;
  useEffect(() => {
    if (serverStep === null) return;
    setSteps((s) =>
      s === null
        ? { screenStep: serverStep, unlockedStep: serverStep }
        : { ...s, unlockedStep: Math.max(s.unlockedStep, serverStep) },
    );
  }, [serverStep]);

  // Focus moves to the new title when the step changes, never on first entry.
  const shownStep = steps?.screenStep ?? null;
  const previousStep = useRef<number | null>(null);
  useEffect(() => {
    if (shownStep === null) return;
    if (previousStep.current !== null && previousStep.current !== shownStep) frame.current?.focusTitle();
    previousStep.current = shownStep;
  }, [shownStep]);

  // No step is ever mid-save yet: a read that says onboarding is done leaves for Today.
  if (view === "app") return <Redirect href="/(app)/(tabs)" />;
  if (view !== "onboarding") return <GateViews view={view} onRetry={() => void query.refetch()} />;
  if (!steps) return <GateViews view="loading" onRetry={() => void query.refetch()} />;

  const step = steps.screenStep;
  const flockName = query.data?.flock?.name ?? null;
  const copy = onboardingStepCopy(step, flockName);

  const onContinue = () => {
    if (step >= ONBOARDING_STEP_COUNT) return;
    setSteps((s) => (s ? { screenStep: s.screenStep + 1, unlockedStep: Math.max(s.unlockedStep, s.screenStep + 1) } : s));
  };
  const onBack = () => setSteps((s) => (s && s.screenStep > 1 ? { ...s, screenStep: s.screenStep - 1 } : s));

  return (
    <OnboardingFrame
      ref={frame}
      step={step}
      title={copy.title}
      explanation={copy.explanation}
      footnote={copy.footnote}
      continueLabel={copy.continueLabel}
      onBack={onBack}
      onSignOut={() => void signOut()}
      onContinue={onContinue}
      busy={signingOut}
    >
      <Text style={[type.body, styles.placeholder, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
        {`Step ${step} of ${ONBOARDING_STEP_COUNT}`}
      </Text>
    </OnboardingFrame>
  );
}

const styles = StyleSheet.create({
  placeholder: { paddingVertical: 12 },
});
