import type { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { RECURRENCE_CHOICES, type DateOnly } from "@flocknerd/shared";
import { useEffect, useRef, type ReactNode } from "react";
import { AccessibilityInfo, findNodeHandle, StyleSheet, Text, TextInput, View } from "react-native";

import type { ChoreComposer } from "../../hooks/useChoreComposer";
import { CHORE_FIELD_MESSAGES, type ChoreField } from "../../lib/choreForm";
import { useTheme } from "../../providers/ThemeProvider";
import { Chip, PrimaryButton } from "../ui";
import { DueRow } from "./DueRow";

type ChoreFormProps = {
  composer: ChoreComposer;
  today: DateOnly;
  onSave(): void;
  /** The bottom sheet needs its own input so the keyboard moves it; the form sheet uses React Native's. */
  TextInputComponent: typeof TextInput | typeof BottomSheetTextInput;
};

// Rendered inside a presenter (the Sheet portal or the form sheet modal): everything arrives as props.
export function ChoreForm({ composer, today, onSave, TextInputComponent }: ChoreFormProps) {
  // Both inputs take React Native's TextInput props and forward its ref; typed as one so the refs line up.
  const Input = TextInputComponent as typeof TextInput;
  const { colors, type, radius } = useTheme();
  const titleRef = useRef<TextInput>(null);
  const noteRef = useRef<TextInput>(null);
  const dueRef = useRef<View>(null);
  const { form, error, saving, picker, fields } = composer;

  // Registered so a save that finds a field error can move focus to that field.
  useEffect(() => {
    const registered = fields.current;
    registered.title = { focus: () => titleRef.current?.focus() };
    registered.note = { focus: () => noteRef.current?.focus() };
    registered.due = {
      focus: () => {
        const node = findNodeHandle(dueRef.current);
        if (node) AccessibilityInfo.setAccessibilityFocus(node);
      },
    };
    return () => {
      registered.title = null;
      registered.note = null;
      registered.due = null;
    };
  }, [fields]);

  if (!form) return null;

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

  const fieldError = (field: ChoreField): ReactNode =>
    error === field ? (
      <Text style={[type.body, { fontSize: 14, color: colors.warmText }]} maxFontSizeMultiplier={1.4}>
        {CHORE_FIELD_MESSAGES[field]}
      </Text>
    ) : null;

  return (
    <View style={styles.form}>
      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
          Chore
        </Text>
        <Input
          ref={titleRef}
          value={form.title}
          onChangeText={(title) => composer.patch({ title })}
          editable={!saving}
          autoCapitalize="sentences"
          accessibilityLabel="Chore name"
          accessibilityHint={error === "title" ? CHORE_FIELD_MESSAGES.title : undefined}
          maxFontSizeMultiplier={1.4}
          style={[inputStyle, styles.title]}
        />
        {fieldError("title")}
      </View>

      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
          Repeats
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Repeats" style={styles.chips}>
          {RECURRENCE_CHOICES.map((c) => (
            <Chip
              key={c.label}
              label={c.label}
              accessibilityRole="radio"
              selected={form.recurrence === c.value}
              disabled={saving}
              onPress={() => composer.patch({ recurrence: c.value })}
            />
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <DueRow
          day={form.dueDay}
          time={form.dueTime}
          today={today}
          disabled={saving}
          picker={picker}
          onPicker={composer.setPicker}
          onChange={composer.patch}
          dateRef={dueRef}
        />
        {fieldError("due")}
      </View>

      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
          Note
        </Text>
        <Input
          ref={noteRef}
          value={form.note}
          onChangeText={(note) => composer.patch({ note })}
          editable={!saving}
          placeholder="Optional"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Note"
          accessibilityHint={error === "note" ? CHORE_FIELD_MESSAGES.note : undefined}
          maxFontSizeMultiplier={1.4}
          style={inputStyle}
        />
        {fieldError("note")}
      </View>

      <PrimaryButton label="Save chore" onPress={onSave} loading={saving} disabled={saving} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
  field: { gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 14 },
  title: { minHeight: 52, fontSize: 18 },
});
