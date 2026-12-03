import React from "react";
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import * as Haptics from "expo-haptics";
import DateTimePicker from "@react-native-community/datetimepicker";
import { dateOnlyToLocalDate, expenseCategoryOptions, formatDateOnly, toDateOnly, type DateOnly } from "@flocknerd/shared";
import { useToday } from "../hooks/useToday";
import { refreshAfterExpense } from "../lib/refresh";
import { trpc } from "../lib/trpc";
import { colors } from "../constants/Colors";
import { parseAmount } from "../lib/amount";
import { showErrorToast } from "../lib/toast";
import { useCurrentFlock } from "../providers/CurrentFlockProvider";

interface LogExpenseModalProps {
  visible: boolean;
  onClose: () => void;
  flockId: string;
}

export default function LogExpenseModal({ visible, onClose, flockId }: LogExpenseModalProps) {
  const today = useToday();
  // A calendar day. The modal stays mounted while hidden, so each opening starts again from today.
  const [date, setDate] = React.useState<DateOnly>(today);
  const [amount, setAmount] = React.useState("");
  const [category, setCategory] = React.useState("feed");
  const [memo, setMemo] = React.useState("");
  const [showDatePicker, setShowDatePicker] = React.useState(false);

  const utils = trpc.useContext();
  const { beginSave } = useCurrentFlock();
  const [saving, setSaving] = React.useState(false);
  // The save in flight, if any. Each save holds its own token, so a finishing save never clears a newer one.
  const inFlight = React.useRef<object | null>(null);
  const createExpense = trpc.expenses.createExpense.useMutation();

  // The form cannot be closed while the request is in flight.
  const close = () => {
    if (saving) return;
    onClose();
  };

  const resetForm = () => {
    setAmount("");
    setCategory("feed");
    setMemo("");
    setShowDatePicker(false);
  };

  React.useEffect(() => {
    if (!visible) resetForm();
  }, [visible]);

  // Opening (hidden -> visible) defaults the date to today's date at that moment; a day picked while the form
  // is open is kept until it closes.
  const wasVisible = React.useRef(false);
  React.useEffect(() => {
    if (visible && !wasVisible.current) setDate(today);
    wasVisible.current = visible;
  }, [visible, today]);

  // Every edit is ignored while the save is in flight (checked synchronously), so nothing typed then is lost.
  const editable = <A extends unknown[]>(fn: (...args: A) => void) => (...args: A) => {
    if (!inFlight.current) fn(...args);
  };

  const handleSubmit = async () => {
    if (inFlight.current) return;
    const numAmount = parseAmount(amount);
    if (numAmount === null) { showErrorToast("Enter a valid amount"); return; }
    const input = {
      flockId,
      date,
      amount: numAmount,
      category,
      memo: memo || undefined,
    };
    const token = {};
    inFlight.current = token;
    const release = beginSave();
    setSaving(true);
    setShowDatePicker(false);
    try {
      await createExpense.mutateAsync(input);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (inFlight.current === token) {
        inFlight.current = null;
        setSaving(false);
      }
      onClose();
      // Never rejects; the form is already closed and the save lock covers the refresh.
      await refreshAfterExpense(utils);
    } catch {
      showErrorToast("Failed to log expense");
    } finally {
      if (inFlight.current === token) {
        inFlight.current = null;
        setSaving(false);
      }
      release();
    }
  };

  const isValid = parseAmount(amount) !== null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.header}>
          <TouchableOpacity onPress={close} disabled={saving} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityLabel="Cancel" accessibilityRole="button">
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Log Expense</Text>
          <TouchableOpacity onPress={handleSubmit} disabled={!isValid || saving} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityLabel="Log expense" accessibilityRole="button" accessibilityState={{ disabled: !isValid || saving, busy: saving }}>
            {saving ? <ActivityIndicator color={colors.tertiary} /> : <Text style={[styles.headerAction, !isValid && { opacity: 0.4 }]}>Log</Text>}
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.form} contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
          {/* Date */}
          <Text style={styles.label}>Date</Text>
          <TouchableOpacity style={[styles.dateButton, saving && styles.disabled]} onPress={editable(() => setShowDatePicker(true))} disabled={saving} accessibilityLabel="Select date" accessibilityRole="button" accessibilityState={{ disabled: saving }}>
            <Text style={styles.dateButtonText}>{formatDateOnly(date, "MMMM d, yyyy")}</Text>
          </TouchableOpacity>
          {showDatePicker && !saving && (
            <DateTimePicker
              value={dateOnlyToLocalDate(date)}
              mode="date"
              maximumDate={dateOnlyToLocalDate(today)}
              onChange={(_, selectedDate) => {
                setShowDatePicker(Platform.OS !== "ios");
                if (inFlight.current) return;
                if (selectedDate) setDate(toDateOnly(selectedDate));
              }}
              display={Platform.OS === "ios" ? "inline" : "default"}
            />
          )}
          {showDatePicker && !saving && Platform.OS === "ios" && (
            <TouchableOpacity style={styles.doneButton} onPress={() => setShowDatePicker(false)} accessibilityLabel="Done choosing date" accessibilityRole="button">
              <Text style={styles.doneButtonText}>Done</Text>
            </TouchableOpacity>
          )}

          {/* Amount */}
          <Text style={styles.label}>Amount</Text>
          <View style={styles.amountContainer}>
            <Text style={styles.currencySymbol}>$</Text>
            <TextInput
              style={styles.amountInput}
              keyboardType="decimal-pad"
              placeholder="0.00"
              value={amount}
              onChangeText={editable(setAmount)}
              editable={!saving}
              placeholderTextColor={colors.gray[400]}
              accessibilityLabel="Expense amount"
            />
          </View>

          {/* Category */}
          <Text style={styles.label}>Category</Text>
          <View style={styles.categorySelector}>
            {expenseCategoryOptions.map((cat) => (
              <TouchableOpacity
                key={cat.value}
                style={[styles.categoryChip, category === cat.value && styles.categoryChipActive]}
                onPress={editable(() => { Haptics.selectionAsync(); setCategory(cat.value); })}
                disabled={saving}
                accessibilityRole="button"
                accessibilityState={{ selected: category === cat.value, disabled: saving }}
              >
                <Text style={[styles.categoryChipText, category === cat.value && styles.categoryChipTextActive]}>
                  {cat.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Memo */}
          <Text style={styles.label}>Memo (optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={3}
            placeholder="What was this expense for?"
            value={memo}
            onChangeText={editable(setMemo)}
            editable={!saving}
            placeholderTextColor={colors.gray[400]}
            accessibilityLabel="Memo"
          />
        </ScrollView>

      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16, borderBottomWidth: 1, borderBottomColor: colors.gray[200] },
  cancelText: { fontSize: 16, color: colors.tertiary },
  headerTitle: { fontSize: 18, fontWeight: "600", color: colors.gray[900] },
  headerAction: { fontSize: 16, fontWeight: "600", color: colors.tertiary },
  form: { flex: 1 },
  formContent: { padding: 16, gap: 8 },
  label: { fontSize: 14, fontWeight: "500", color: colors.gray[700], marginTop: 8 },
  dateButton: { backgroundColor: colors.white, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: colors.gray[200] },
  dateButtonText: { fontSize: 16, color: colors.gray[800] },
  disabled: { opacity: 0.5 },
  doneButton: { alignSelf: "flex-end", paddingVertical: 8, paddingHorizontal: 16 },
  doneButtonText: { fontSize: 16, color: colors.tertiary, fontWeight: "500" },
  amountContainer: { flexDirection: "row", alignItems: "center", backgroundColor: colors.white, borderRadius: 12, borderWidth: 1, borderColor: colors.gray[200], paddingHorizontal: 16 },
  currencySymbol: { fontSize: 20, fontWeight: "600", color: colors.gray[500], marginRight: 4 },
  amountInput: { flex: 1, padding: 16, fontSize: 20, fontWeight: "600", color: colors.gray[900] },
  categorySelector: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  categoryChip: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.gray[200] },
  categoryChipActive: { backgroundColor: colors.tertiary, borderColor: colors.tertiary },
  categoryChipText: { fontSize: 14, color: colors.gray[700] },
  categoryChipTextActive: { color: colors.white },
  input: { backgroundColor: colors.white, borderRadius: 12, padding: 16, fontSize: 16, borderWidth: 1, borderColor: colors.gray[200], color: colors.gray[900] },
  textArea: { minHeight: 80, textAlignVertical: "top" },
});
