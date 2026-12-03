import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import {
  editGroupYear,
  groupRowView,
  stepGroupCount,
  type GroupField,
  type GroupForm,
} from "@flocknerd/shared";
import { forwardRef, useImperativeHandle, useRef, useState, type ReactNode, type RefObject } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { IconButton } from "../ui/IconButton";
import { PrimaryButton } from "../ui/PrimaryButton";
import { Sheet, type SheetHandle } from "../ui/Sheet";
import { pressedStyle } from "../ui/pressed";
import { groupSheetError, groupSheetFieldError, type GroupSheetField } from "../../lib/onboardingFlow";

export type GroupSheetHandle = {
  /** `error`: the group's failure from Continue, shown under its field, focused and announced once the sheet is open. */
  present(form: GroupForm, isNew: boolean, error?: GroupField | null): void;
};

type GroupSheetProps = {
  canRemove: boolean;
  onDone(f: GroupForm): void;
  onRemove(key: string): void;
};

// Takes React Native's TextInput props and forwards its ref; typed as one so the refs line up.
const Input = BottomSheetTextInput as unknown as typeof TextInput;

type ShownField = GroupSheetField;

/**
 * One breed group's details (Onboarding.html's breed sheet): breed, an optional name, the hen count and eggs per
 * year. Done checks the group as Continue would and hands it back; nothing is sent from here.
 */
export const GroupSheet = forwardRef<GroupSheetHandle, GroupSheetProps>(function GroupSheet(
  { canRemove, onDone, onRemove },
  ref,
) {
  const { colors, type, radius } = useTheme();
  const sheet = useRef<SheetHandle>(null);
  const [form, setForm] = useState<GroupForm | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState<{ field: ShownField; message: string } | null>(null);
  // A starting error waits here until the sheet has opened, then is focused and announced.
  const pending = useRef<{ field: ShownField; message: string } | null>(null);
  const inputs: Record<ShownField, RefObject<TextInput | null>> = {
    breed: useRef<TextInput>(null),
    name: useRef<TextInput>(null),
    count: useRef<TextInput>(null),
    rate: useRef<TextInput>(null),
  };

  useImperativeHandle(
    ref,
    () => ({
      present(next, fresh, field) {
        const initial = field ? groupSheetFieldError(next, field) : null;
        setForm(next);
        setIsNew(fresh);
        setError(initial);
        pending.current = initial;
        sheet.current?.present();
      },
    }),
    [],
  );

  // Presenting moves VoiceOver into the sheet, which would cut off an earlier announcement: say it once open.
  const onOpen = () => {
    const initial = pending.current;
    pending.current = null;
    if (!initial) return;
    inputs[initial.field].current?.focus();
    AccessibilityInfo.announceForAccessibility(initial.message);
  };

  const edit = (change: (f: GroupForm) => GroupForm) => {
    setForm((f) => (f ? change(f) : f));
    setError(null);
    pending.current = null;
  };

  const done = () => {
    if (!form) return;
    const field = groupSheetError(form);
    if (field) {
      const { field: shown, message } = groupSheetFieldError(form, field);
      setError({ field: shown, message });
      AccessibilityInfo.announceForAccessibility(message);
      inputs[shown].current?.focus();
      return;
    }
    onDone(form);
    sheet.current?.dismiss();
  };

  const remove = () => {
    if (!form) return;
    onRemove(form.key);
    sheet.current?.dismiss();
  };

  const step = (delta: 1 | -1) => {
    if (!form) return;
    const next = { ...form, countText: stepGroupCount(form, delta) };
    edit(() => next);
    AccessibilityInfo.announceForAccessibility(groupRowView(next).countLabel);
  };

  const inputStyle = (field: ShownField) => [
    type.body,
    styles.input,
    {
      fontSize: 16,
      color: colors.text,
      backgroundColor: colors.surface,
      borderColor: error?.field === field ? colors.warmText : colors.border,
      borderRadius: radius.input,
    },
  ];

  const errorFor = (field: ShownField): string | null => (error?.field === field ? error.message : null);

  const fieldError = (field: ShownField): ReactNode => {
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

  return (
    <Sheet
      ref={sheet}
      title={isNew ? "Add breed" : "Edit breed"}
      onOpen={onOpen}
      onDismiss={() => {
        pending.current = null;
      }}
    >
      {form ? (
        <View style={styles.form}>
          <View style={styles.field}>
            {label("Breed")}
            <Input
              ref={inputs.breed}
              value={form.breed}
              onChangeText={(breed) => edit((f) => ({ ...f, breed }))}
              autoCapitalize="words"
              returnKeyType="next"
              accessibilityLabel="Breed"
              accessibilityHint={errorFor("breed") ?? undefined}
              maxFontSizeMultiplier={1.4}
              style={inputStyle("breed")}
            />
            {fieldError("breed")}
          </View>

          <View style={styles.field}>
            {label("Group name")}
            <Input
              ref={inputs.name}
              value={form.name}
              onChangeText={(name) => edit((f) => ({ ...f, name }))}
              autoCapitalize="words"
              returnKeyType="next"
              placeholder="Optional"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Group name"
              accessibilityHint={errorFor("name") ?? undefined}
              maxFontSizeMultiplier={1.4}
              style={inputStyle("name")}
            />
            {fieldError("name")}
          </View>

          <View style={styles.field}>
            {label("Hens")}
            <View style={styles.stepper}>
              <IconButton
                icon="minus"
                variant="muted"
                iconSize={18}
                iconStrokeWidth={2.5}
                onPress={() => step(-1)}
                accessibilityLabel="One fewer hen"
              />
              <Input
                ref={inputs.count}
                value={form.countText}
                onChangeText={(countText) => edit((f) => ({ ...f, countText }))}
                keyboardType="number-pad"
                accessibilityLabel="Hens"
                accessibilityHint={errorFor("count") ?? undefined}
                maxFontSizeMultiplier={1.3}
                style={[inputStyle("count"), styles.countInput]}
              />
              <IconButton
                icon="plus"
                variant="muted"
                iconSize={18}
                iconStrokeWidth={2.5}
                onPress={() => step(1)}
                accessibilityLabel="One more hen"
              />
            </View>
            {fieldError("count")}
          </View>

          <View style={styles.field}>
            {label("Typical eggs per year")}
            <Input
              ref={inputs.rate}
              value={form.yearText}
              onChangeText={(text) => edit((f) => editGroupYear(f, text))}
              keyboardType="numbers-and-punctuation"
              placeholder="e.g. 250–300"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Typical eggs per year"
              accessibilityHint={errorFor("rate") ?? "A number or a range"}
              maxFontSizeMultiplier={1.4}
              style={inputStyle("rate")}
            />
            {fieldError("rate") ?? (
              <Text style={[type.body, styles.hint, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
                A number or a range
              </Text>
            )}
          </View>

          <PrimaryButton label="Done" onPress={done} />

          {canRemove && !isNew ? (
            <Pressable
              onPress={remove}
              accessibilityRole="button"
              accessibilityLabel="Remove breed"
              style={({ pressed }) => [styles.remove, pressed && pressedStyle.pressed]}
            >
              <Text style={[type.label, styles.removeLabel, { color: colors.warmText }]} maxFontSizeMultiplier={1.4}>
                Remove breed
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
});

const styles = StyleSheet.create({
  form: { gap: 16 },
  field: { gap: 6 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 14 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 12 },
  countInput: { flex: 1, textAlign: "center", fontVariant: ["tabular-nums"] },
  error: { fontSize: 14 },
  hint: { fontSize: 13 },
  remove: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  removeLabel: { fontSize: 15 },
});
