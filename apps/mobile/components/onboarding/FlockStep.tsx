import { ONBOARDING_FLOCK_MESSAGES, flockStepSubmission, flockTypeChoices } from "@flocknerd/shared";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, StyleSheet, Text, TextInput, View } from "react-native";

import { flockFormFromContext, type FlockForm, type OnboardingFlow } from "../../lib/onboardingFlow";
import type { OnboardingState } from "../../lib/freshQuery";
import { trpc } from "../../lib/trpc";
import { useTheme } from "../../providers/ThemeProvider";
import { Chip } from "../ui/Chip";
import type { RenderStepFrame } from "./WelcomeStep";

/** Step 2: the first flock's name, type and description. Holds only its form; saving belongs to the flow. */
export function FlockStep({
  context,
  flow,
  renderFrame,
}: {
  context: OnboardingState["context"] | null | undefined;
  flow: OnboardingFlow;
  renderFrame: RenderStepFrame;
}) {
  const { colors, type, radius } = useTheme();
  const state = useSyncExternalStore(flow.subscribe, flow.state);
  const [form, setForm] = useState<FlockForm>(() => flockFormFromContext(context));
  const savedType = context?.flock?.type ?? null;
  const choices = useMemo(() => flockTypeChoices(savedType || null), [savedType]);
  const nameRef = useRef<TextInput>(null);
  const save = trpc.onboarding.saveFirstFlock.useMutation();
  // Read-only while a save is in flight or has landed without moving on: a retry then only repeats the read.
  const disabled = state.holdContent;
  const nameError = state.fieldErrors.name ?? null;

  const onContinue = () => {
    if (flow.busy() || flow.recoveryFailed()) return;
    if (flow.state().phase === "saved") {
      // The save landed: Continue retries the read only, so the form isn't checked (or sent) again.
      void flow.submit(() => Promise.reject(new Error("unreachable: a landed save is never sent again")));
      return;
    }
    const result = flockStepSubmission(form);
    if (!result.ok) {
      const message = ONBOARDING_FLOCK_MESSAGES[result.error];
      flow.setFieldErrors({ name: message });
      AccessibilityInfo.announceForAccessibility(message);
      nameRef.current?.focus();
      return;
    }
    void flow.submit(() => save.mutateAsync(result.input));
  };

  const inputStyle = [
    type.body,
    styles.input,
    {
      fontSize: 16,
      color: colors.text,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radius.input,
    },
  ];

  return renderFrame(
    <View style={styles.form}>
      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
          Flock name
        </Text>
        <TextInput
          ref={nameRef}
          value={form.name}
          onChangeText={(name) => setForm((f) => ({ ...f, name }))}
          editable={!disabled}
          autoCapitalize="words"
          returnKeyType="next"
          accessibilityLabel="Flock name"
          accessibilityHint={nameError ?? undefined}
          maxFontSizeMultiplier={1.4}
          style={[inputStyle, nameError ? { borderColor: colors.warmText } : null]}
        />
        {nameError ? (
          <Text
            style={[type.body, styles.error, { color: colors.warmText }]}
            accessibilityLiveRegion="polite"
            maxFontSizeMultiplier={1.4}
          >
            {nameError}
          </Text>
        ) : null}
      </View>

      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
          Type
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Type" style={styles.chips}>
          {choices.map((c) => (
            <Chip
              key={c.value}
              label={c.label}
              accessibilityRole="radio"
              selected={form.type === c.value}
              disabled={disabled}
              onPress={() => setForm((f) => ({ ...f, type: c.value }))}
            />
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
          Description
        </Text>
        <TextInput
          value={form.description}
          onChangeText={(description) => setForm((f) => ({ ...f, description }))}
          editable={!disabled}
          multiline
          placeholder="Optional"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Description"
          maxFontSizeMultiplier={1.4}
          style={[inputStyle, styles.multiline]}
        />
      </View>
    </View>,
    onContinue,
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  field: { gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 14 },
  multiline: { minHeight: 96, paddingTop: 12, paddingBottom: 12, textAlignVertical: "top" },
  error: { fontSize: 14 },
});
