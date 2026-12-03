import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { expenseCategoryOptions, type DateOnly } from "@flocknerd/shared";
import { forwardRef, useImperativeHandle, useRef } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import type { ExpenseComposer } from "../../hooks/useExpenseComposer";
import { effectiveDate, type ExpenseDraft } from "../../lib/addDraft";
import { parseAmount } from "../../lib/amount";
import { useTheme } from "../../providers/ThemeProvider";
import { Chip, PrimaryButton, SegmentedControl, Sheet, type SheetHandle } from "../ui";
import { DateRow } from "./DateRow";

type FormProps = {
  draft: ExpenseDraft;
  today: DateOnly;
  saving: boolean;
  showPicker: boolean;
  onPatch(patch: Partial<ExpenseDraft>): void;
  onTogglePicker(open?: boolean): void;
  onSave(): void;
  /** The bottom sheet needs its own input so the keyboard moves it; the form sheet uses React Native's. */
  TextInputComponent: typeof TextInput | typeof BottomSheetTextInput;
};

const modeOptions = [{ value: "expense", label: "Expense" }];

// Rendered inside a presenter (the Sheet portal or the form sheet modal): everything arrives as props.
export function ExpenseForm({
  draft,
  today,
  saving,
  showPicker,
  onPatch,
  onTogglePicker,
  onSave,
  TextInputComponent,
}: FormProps) {
  const Input = TextInputComponent;
  const { colors, type, radius } = useTheme();
  const amount = parseAmount(draft.amount);

  return (
    <View style={styles.form}>
      <SegmentedControl
        options={modeOptions}
        value="expense"
        onChange={() => {}}
        size="full"
        accessibilityLabel="What to add"
      />

      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]}>Amount</Text>
        <View style={[styles.amountRow, { borderBottomColor: colors.primary }]}>
          <Text style={[styles.dollar, { color: colors.primary }]} maxFontSizeMultiplier={1.2}>
            $
          </Text>
          <Input
            value={draft.amount}
            onChangeText={(amountText) => onPatch({ amount: amountText })}
            editable={!saving}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Amount in dollars"
            maxFontSizeMultiplier={1.2}
            // No lineHeight: on iOS a single-line input with one draws its text at the top of the box.
            style={[
              styles.amountInput,
              { fontFamily: type.bigNumber.fontFamily, fontSize: type.bigNumber.fontSize, color: colors.text },
            ]}
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]}>Category</Text>
        <View style={styles.chips}>
          {expenseCategoryOptions.map((c) => (
            <Chip
              key={c.value}
              label={c.label}
              selected={draft.category === c.value}
              disabled={saving}
              onPress={() => onPatch({ category: c.value })}
            />
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]}>What was it?</Text>
        <Input
          value={draft.memo}
          onChangeText={(memo) => onPatch({ memo })}
          editable={!saving}
          placeholder="Optional"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="What was it?"
          maxFontSizeMultiplier={1.4}
          style={[
            type.body,
            styles.memo,
            {
              fontSize: 16,
              color: colors.text,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radius.input,
            },
          ]}
        />
      </View>

      <DateRow
        date={effectiveDate(draft, today)}
        today={today}
        disabled={saving}
        showPicker={showPicker}
        // Every picked day is stored as picked, today included; only an untouched date follows today.
        onDate={(date) => onPatch({ date })}
        onTogglePicker={onTogglePicker}
      />

      <PrimaryButton label="Save expense" onPress={onSave} loading={saving} disabled={saving || amount === null} />
    </View>
  );
}

type AddSheetProps = {
  composer: ExpenseComposer;
  /** Fires after any dismissal of the bottom sheet. */
  onDismiss?: () => void;
};

/** The phone presenter: Add in a bottom sheet. All state lives in the composer. */
export const AddSheet = forwardRef<{ present(): void }, AddSheetProps>(function AddSheet({ composer, onDismiss }, ref) {
  const sheet = useRef<SheetHandle>(null);

  useImperativeHandle(ref, () => ({ present: () => sheet.current?.present() }), []);

  return (
    <Sheet
      ref={sheet}
      title={`Add to ${composer.flockName ?? "your flock"}`}
      busy={composer.saving}
      onDismiss={() => {
        composer.togglePicker(false);
        onDismiss?.();
      }}
    >
      {composer.draft ? (
        <ExpenseForm
          draft={composer.draft}
          today={composer.today}
          saving={composer.saving}
          showPicker={composer.showPicker}
          onPatch={composer.patch}
          onTogglePicker={composer.togglePicker}
          onSave={() => void composer.save(() => sheet.current?.dismiss())}
          TextInputComponent={BottomSheetTextInput}
        />
      ) : null}
    </Sheet>
  );
});

const styles = StyleSheet.create({
  form: { gap: 14 },
  field: { gap: 6 },
  amountRow: { flexDirection: "row", alignItems: "baseline", gap: 4, borderBottomWidth: 2 },
  dollar: { fontFamily: "BricolageGrotesque_800ExtraBold", fontSize: 32 },
  amountInput: { flex: 1, minHeight: 60, fontVariant: ["tabular-nums"], paddingVertical: 0 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  memo: { height: 48, borderWidth: 1, paddingHorizontal: 14 },
});
