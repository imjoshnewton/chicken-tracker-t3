import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { expenseCategoryOptions, type DateOnly } from "@flocknerd/shared";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { draftForFlock, effectiveDate, type ExpenseDraft } from "../../lib/addDraft";
import { parseAmount } from "../../lib/amount";
import { refreshAfterExpense } from "../../lib/refresh";
import { showErrorToast, showSuccessToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";
import { useToday } from "../../hooks/useToday";
import { useCurrentFlock } from "../../providers/CurrentFlockProvider";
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
};

const modeOptions = [{ value: "expense", label: "Expense" }];

// Rendered inside the Sheet portal: everything arrives as props from AddSheet's body.
export function ExpenseForm({ draft, today, saving, showPicker, onPatch, onTogglePicker, onSave }: FormProps) {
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
          <BottomSheetTextInput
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
        <BottomSheetTextInput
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

export const AddSheet = forwardRef<{ present(): void }>(function AddSheet(_props, ref) {
  const { flockId, flock, beginSave } = useCurrentFlock();
  const today = useToday();
  const utils = trpc.useUtils();
  const createExpense = trpc.expenses.createExpense.useMutation();
  const sheet = useRef<SheetHandle>(null);

  // The draft belongs to the flock it was started for; it survives dismiss and is replaced for another flock.
  const [stored, setStored] = useState<ExpenseDraft | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  // The save in flight, if any. Each save holds its own token, so a finishing save never clears a newer one.
  const inFlight = useRef<object | null>(null);

  const draft = flockId ? draftForFlock(stored, flockId) : null;

  useImperativeHandle(
    ref,
    () => ({
      present: () => {
        if (inFlight.current || !flockId) return;
        setStored((d) => draftForFlock(d, flockId));
        setShowPicker(false);
        sheet.current?.present();
      },
    }),
    [flockId],
  );

  const patch = (p: Partial<ExpenseDraft>) => {
    // Changes made while the save is in flight would be dropped when the draft clears, so none are taken.
    if (!flockId || inFlight.current) return;
    setStored((d) => ({ ...draftForFlock(d, flockId), ...p }));
  };

  const save = async () => {
    if (inFlight.current || !flockId || !draft) return;
    const amount = parseAmount(draft.amount);
    if (amount === null) return;
    // The target is captured now; the result applies only to it.
    const captured = {
      flockId,
      date: effectiveDate(draft, today),
      amount,
      category: draft.category,
      memo: draft.memo.trim(),
    };
    const token = {};
    inFlight.current = token;
    setSaving(true);
    setShowPicker(false);
    const release = beginSave();
    let ok = false;
    try {
      try {
        await createExpense.mutateAsync({
          flockId: captured.flockId,
          date: captured.date,
          amount: captured.amount,
          category: captured.category,
          ...(captured.memo ? { memo: captured.memo } : {}),
        });
        ok = true;
      } catch {
        showErrorToast("Couldn't save the expense. Try again.");
        return;
      }
      // Only the draft of the flock that was saved is cleared.
      setStored((d) => (d && d.flockId === captured.flockId ? null : d));
      setShowPicker(false);
      sheet.current?.dismiss();
      showSuccessToast("Expense saved");
      if (inFlight.current === token) {
        inFlight.current = null;
        setSaving(false);
      }
      // Held inside the save so the lock covers it; never rejects (stale lists refresh on their next fetch).
      await refreshAfterExpense(utils);
    } finally {
      if (inFlight.current === token) {
        inFlight.current = null;
        setSaving(false);
      }
      release(ok ? "ok" : "failed");
    }
  };

  return (
    <Sheet
      ref={sheet}
      title={`Add to ${flock?.name ?? "your flock"}`}
      busy={saving}
      onDismiss={() => setShowPicker(false)}
    >
      {draft ? (
        <ExpenseForm
          draft={draft}
          today={today}
          saving={saving}
          showPicker={showPicker}
          onPatch={patch}
          onTogglePicker={(open) => setShowPicker((p) => open ?? !p)}
          onSave={save}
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
