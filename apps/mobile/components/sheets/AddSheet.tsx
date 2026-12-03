import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { expenseCategoryOptions, type DateOnly } from "@flocknerd/shared";
import { forwardRef, useEffect, useImperativeHandle, useRef, type MutableRefObject, type ReactNode } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { effectiveDate, type ExpenseDraft } from "../../lib/addDraft";
import { parseAmount } from "../../lib/amount";
import { EXPENSE_ERROR_MESSAGES, type ExpenseFieldError } from "../../lib/expenseEdit";
import type { ExpenseFieldFocus } from "../../hooks/useExpenseComposer";
import { useTheme } from "../../providers/ThemeProvider";
import { Chip, PrimaryButton, Sheet, type SheetHandle } from "../ui";
import { DateRow } from "./DateRow";

type FormProps = {
  draft: ExpenseDraft;
  today: DateOnly;
  saving: boolean;
  showPicker: boolean;
  onPatch(patch: Partial<ExpenseDraft>): void;
  onTogglePicker(open?: boolean): void;
  onSave(): void;
  /** The limit the last press ran into, shown under its field. */
  error?: ExpenseFieldError | null;
  /** Where the form registers its amount and note inputs so a limit error can focus them. */
  fields?: MutableRefObject<ExpenseFieldFocus>;
  /** Defaults to "Save expense". */
  submitLabel?: string;
  /** The bottom sheet needs its own input so the keyboard moves it; the form sheet uses React Native's. */
  TextInputComponent: typeof TextInput | typeof BottomSheetTextInput;
};

// Rendered inside a presenter (the Sheet portal or the form sheet modal): everything arrives as props.
export function ExpenseForm({
  draft,
  today,
  saving,
  showPicker,
  onPatch,
  onTogglePicker,
  onSave,
  error = null,
  fields,
  submitLabel = "Save expense",
  TextInputComponent,
}: FormProps) {
  // Both inputs take React Native's TextInput props and forward its ref; typed as one so the refs line up.
  const Input = TextInputComponent as typeof TextInput;
  const { colors, type, radius } = useTheme();
  const amount = parseAmount(draft.amount);
  const amountRef = useRef<TextInput>(null);
  const memoRef = useRef<TextInput>(null);

  // Registered so a press over a limit can move focus to that input.
  useEffect(() => {
    if (!fields) return;
    const registered = fields.current;
    registered.amountMax = { focus: () => amountRef.current?.focus() };
    registered.memo = { focus: () => memoRef.current?.focus() };
    return () => {
      registered.amountMax = null;
      registered.memo = null;
    };
  }, [fields]);

  const fieldError = (field: ExpenseFieldError): ReactNode =>
    error === field ? (
      <Text style={[type.body, styles.error, { color: colors.warmText }]} maxFontSizeMultiplier={1.4}>
        {EXPENSE_ERROR_MESSAGES[field]}
      </Text>
    ) : null;

  return (
    <View style={styles.form}>
      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]}>Amount</Text>
        <View style={[styles.amountRow, { borderBottomColor: colors.primary }]}>
          <Text style={[styles.dollar, { color: colors.primary }]} maxFontSizeMultiplier={1.2}>
            $
          </Text>
          <Input
            ref={amountRef}
            value={draft.amount}
            onChangeText={(amountText) => onPatch({ amount: amountText })}
            editable={!saving}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Amount in dollars"
            accessibilityHint={error === "amountMax" ? EXPENSE_ERROR_MESSAGES.amountMax : undefined}
            maxFontSizeMultiplier={1.2}
            // No lineHeight: on iOS a single-line input with one draws its text at the top of the box.
            style={[
              styles.amountInput,
              { fontFamily: type.bigNumber.fontFamily, fontSize: type.bigNumber.fontSize, color: colors.text },
            ]}
          />
        </View>
        {fieldError("amountMax")}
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
          ref={memoRef}
          value={draft.memo}
          onChangeText={(memo) => onPatch({ memo })}
          editable={!saving}
          placeholder="Optional"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="What was it?"
          accessibilityHint={error === "memo" ? EXPENSE_ERROR_MESSAGES.memo : undefined}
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
        {fieldError("memo")}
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

      <PrimaryButton label={submitLabel} onPress={onSave} loading={saving} disabled={saving || amount === null} />
    </View>
  );
}

type AddSheetProps = {
  title: string;
  /** While true the sheet can't be dismissed. */
  busy: boolean;
  /** Fires after any dismissal of the bottom sheet. */
  onDismiss?: () => void;
  /** The body, given this sheet's close and its text input. */
  children(close: () => void, TextInputComponent: typeof BottomSheetTextInput): ReactNode;
};

/** The phone presenter: Add in a bottom sheet. All state lives in the provider's composers. */
export const AddSheet = forwardRef<{ present(): void }, AddSheetProps>(function AddSheet(
  { title, busy, onDismiss, children },
  ref,
) {
  const sheet = useRef<SheetHandle>(null);

  useImperativeHandle(ref, () => ({ present: () => sheet.current?.present() }), []);

  return (
    <Sheet ref={sheet} title={title} busy={busy} onDismiss={onDismiss}>
      {children(() => sheet.current?.dismiss(), BottomSheetTextInput)}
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
  error: { fontSize: 14 },
});
