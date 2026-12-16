import { ONBOARDING_EGG_LOG_MESSAGES, eggLogSubmission, onboardingTotals, type EggLogForm } from "@flocknerd/shared";
import { useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, StyleSheet, Text, TextInput, View, findNodeHandle } from "react-native";

import { useTodayOnFocus } from "../../hooks/useToday";
import type { OnboardingState } from "../../lib/freshQuery";
import { eggCountLabel, eggLogStepForm, stepEggCount, type OnboardingFlow } from "../../lib/onboardingFlow";
import { trpc } from "../../lib/trpc";
import { useTheme } from "../../providers/ThemeProvider";
import { DateRow } from "../sheets/DateRow";
import { Chip } from "../ui/Chip";
import { IconButton } from "../ui/IconButton";
import { SegmentedControl } from "../ui/SegmentedControl";
import { TotalsStrip } from "./TotalsStrip";
import type { RenderStepFrame } from "./WelcomeStep";

type Breed = NonNullable<OnboardingState["flock"]>["breeds"][number];
type Field = "date" | "count" | "notes";

const MODE_OPTIONS: { value: EggLogForm["mode"]; label: string }[] = [
  { value: "skip", label: "Skip for now" },
  { value: "log", label: "Log eggs" },
];

/** The field each check error sits under. */
const fieldFor = (error: keyof typeof ONBOARDING_EGG_LOG_MESSAGES): Field =>
  error === "count" ? "count" : error === "long" ? "notes" : "date";

/**
 * Step 4: an optional first egg log (skip, or a day, a count, a breed and notes). Holds only its form; saving belongs
 * to the flow (a missing flock found by the save goes through its recovery).
 */
export function EggLogStep({
  context,
  breeds,
  flow,
  renderFrame,
}: {
  context: OnboardingState["context"] | null | undefined;
  breeds: Breed[];
  flow: OnboardingFlow;
  renderFrame: RenderStepFrame;
}) {
  const { colors, type, radius } = useTheme();
  const state = useSyncExternalStore(flow.subscribe, flow.state);
  const today = useTodayOnFocus();
  const live = breeds.filter((b) => !b.deleted);
  const breedIds = live.map((b) => b.id);
  const breedChoices = [
    { id: "", title: "All breeds" },
    ...live.map((b) => ({ id: b.id, title: b.name || b.breed || "Unnamed breed" })),
  ];
  const [form, setForm] = useState<EggLogForm>(() => eggLogStepForm(context?.firstEggLog, today, breedIds));
  const [showPicker, setShowPicker] = useState(false);
  const countRef = useRef<TextInput>(null);
  const notesRef = useRef<TextInput>(null);
  const dateRef = useRef<View>(null);
  const save = trpc.onboarding.saveFirstEggLog.useMutation();
  // Read-only while a save is in flight or has landed without moving on: a retry then only repeats the read.
  const disabled = state.holdContent;
  const errorFor = (field: Field) => state.fieldErrors[field] ?? null;

  const change = (patch: Partial<EggLogForm>) => {
    if (flow.holdContent()) return;
    setForm((f) => ({ ...f, ...patch }));
    if (Object.keys(flow.state().fieldErrors).length > 0) flow.setFieldErrors({});
  };

  const step = (delta: 1 | -1) => {
    const next = stepEggCount(form.countText, delta);
    change({ countText: next });
    AccessibilityInfo.announceForAccessibility(eggCountLabel(next));
  };

  const onContinue = () => {
    if (flow.busy() || flow.recoveryFailed()) return;
    if (flow.state().phase === "saved") {
      // The save landed: Continue retries the read only, so the form isn't checked (or sent) again.
      void flow.submit(() => Promise.reject(new Error("unreachable: a landed save is never sent again")));
      return;
    }
    const result = eggLogSubmission(form, today, breedIds);
    if (!result.ok) {
      const field = fieldFor(result.error);
      const message = ONBOARDING_EGG_LOG_MESSAGES[result.error];
      flow.setFieldErrors({ [field]: message });
      AccessibilityInfo.announceForAccessibility(message);
      if (field === "count") countRef.current?.focus();
      else if (field === "notes") notesRef.current?.focus();
      else {
        const node = findNodeHandle(dateRef.current);
        if (node) AccessibilityInfo.setAccessibilityFocus(node);
      }
      return;
    }
    // The day goes exactly as the form holds it: a `YYYY-MM-DD` string, never a Date.
    const input = result.input;
    void flow.submit(() => save.mutateAsync(input));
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

  const errorText = (field: Field) => {
    const message = errorFor(field);
    return message ? (
      <Text
        style={[type.body, styles.error, { color: colors.warmText }]}
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={1.4}
      >
        {message}
      </Text>
    ) : null;
  };

  const label = (text: string) => (
    <Text style={[type.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
      {text}
    </Text>
  );

  const countError = errorFor("count");
  const notesError = errorFor("notes");

  return renderFrame(
    <View style={styles.form}>
      <SegmentedControl
        options={MODE_OPTIONS}
        value={form.mode}
        onChange={(mode) => change({ mode })}
        size="full"
        accessibilityLabel="Your first eggs"
        disabled={disabled}
      />

      {form.mode === "log" ? (
        <>
          <View style={styles.field}>
            <DateRow
              date={form.date}
              today={today}
              disabled={disabled}
              showPicker={showPicker}
              onDate={(date) => change({ date })}
              onTogglePicker={(open) => setShowPicker((v) => open ?? !v)}
              pillRef={dateRef}
              accessibilityHint={errorFor("date") ?? undefined}
            />
            {errorText("date")}
          </View>

          <View style={styles.field}>
            {label("Eggs")}
            <View style={styles.stepper}>
              <IconButton
                icon="minus"
                variant="muted"
                iconSize={18}
                iconStrokeWidth={2.5}
                onPress={() => step(-1)}
                disabled={disabled}
                accessibilityLabel="One fewer egg"
              />
              <TextInput
                ref={countRef}
                value={form.countText}
                onChangeText={(countText) => change({ countText: countText.replace(/[^0-9]/g, "") })}
                editable={!disabled}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={3}
                selectTextOnFocus
                accessibilityLabel={`Eggs, ${eggCountLabel(form.countText)}`}
                accessibilityHint={countError ?? undefined}
                maxFontSizeMultiplier={1.3}
                style={[
                  inputStyle,
                  styles.count,
                  { color: colors.primary },
                  countError ? { borderColor: colors.warmText } : null,
                ]}
              />
              <IconButton
                icon="plus"
                variant="muted"
                iconSize={18}
                iconStrokeWidth={2.5}
                onPress={() => step(1)}
                disabled={disabled}
                accessibilityLabel="One more egg"
              />
            </View>
            {errorText("count")}
          </View>

          <View style={styles.field}>
            {label("Breed")}
            <View accessibilityRole="radiogroup" accessibilityLabel="Breed" style={styles.chips}>
              {breedChoices.map((c) => (
                <Chip
                  key={c.id || "all"}
                  label={c.title}
                  accessibilityRole="radio"
                  selected={form.breedId === c.id}
                  disabled={disabled}
                  onPress={() => change({ breedId: c.id })}
                />
              ))}
            </View>
          </View>

          <View style={styles.field}>
            {label("Notes")}
            <TextInput
              ref={notesRef}
              value={form.notes}
              onChangeText={(notes) => change({ notes })}
              editable={!disabled}
              multiline
              placeholder="Optional"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Notes"
              accessibilityHint={notesError ?? undefined}
              maxFontSizeMultiplier={1.4}
              style={[inputStyle, styles.multiline, notesError ? { borderColor: colors.warmText } : null]}
            />
            {errorText("notes")}
          </View>
        </>
      ) : null}
    </View>,
    onContinue,
    <TotalsStrip items={onboardingTotals(live, today).items} />,
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  field: { gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 14 },
  count: { minWidth: 72, textAlign: "center", fontVariant: ["tabular-nums"] },
  multiline: { minHeight: 96, paddingTop: 12, paddingBottom: 12, textAlignVertical: "top" },
  error: { fontSize: 14 },
});
