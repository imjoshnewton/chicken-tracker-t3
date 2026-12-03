import { PRIMARY_GOAL_OPTIONS, SETUP_INTENT_OPTIONS } from "@flocknerd/shared";
import { useState, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { welcomeFormFrom, type OnboardingFlow, type WelcomeForm } from "../../lib/onboardingFlow";
import type { OnboardingState } from "../../lib/freshQuery";
import { trpc } from "../../lib/trpc";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui/Card";
import { ChoiceList } from "../ui/ChoiceList";

/** Wraps a step's content in the shared frame; `totals` sits beside the heading on wide and under the content on phone. */
export type RenderStepFrame = (content: ReactNode, onContinue: () => void, totals?: ReactNode) => ReactElement;

const INTENT_CHOICES = [...SETUP_INTENT_OPTIONS];
const GOAL_CHOICES = [...PRIMARY_GOAL_OPTIONS];

/** Step 1: two questions. Holds only its answers; saving and moving on belong to the flow. */
export function WelcomeStep({
  context,
  flow,
  renderFrame,
}: {
  context: OnboardingState["context"] | null | undefined;
  flow: OnboardingFlow;
  renderFrame: RenderStepFrame;
}) {
  const { colors, type } = useTheme();
  const state = useSyncExternalStore(flow.subscribe, flow.state);
  const [form, setForm] = useState<WelcomeForm>(() => welcomeFormFrom(context));
  const save = trpc.onboarding.saveWelcome.useMutation();
  const disabled = state.holdContent;

  const onContinue = () => {
    void flow.submit(() => save.mutateAsync(form));
  };

  const group = (label: string, list: ReactNode) => (
    <View style={styles.group}>
      <Text style={[type.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label}>
        <Card padded={false}>{list}</Card>
      </View>
    </View>
  );

  return renderFrame(
    <View style={styles.form}>
      {group(
        "How are you starting?",
        <ChoiceList
          options={INTENT_CHOICES}
          selected={form.setupIntent}
          disabled={disabled}
          onSelect={(value) => {
            const option = SETUP_INTENT_OPTIONS.find((o) => o.value === value);
            if (option) setForm((f) => ({ ...f, setupIntent: option.value }));
          }}
        />,
      )}
      {group(
        "What matters most first?",
        <ChoiceList
          options={GOAL_CHOICES}
          selected={form.primaryGoal}
          disabled={disabled}
          onSelect={(value) => {
            const option = PRIMARY_GOAL_OPTIONS.find((o) => o.value === value);
            if (option) setForm((f) => ({ ...f, primaryGoal: option.value }));
          }}
        />,
      )}
    </View>,
    onContinue,
  );
}

const styles = StyleSheet.create({
  form: { gap: 20 },
  group: { gap: 8 },
});
