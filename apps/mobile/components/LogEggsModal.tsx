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
import { dateOnlyToLocalDate, formatDateOnly, toDateOnly, type DateOnly } from "@flocknerd/shared";
import { useToday } from "../hooks/useToday";
import { refreshAfterLog } from "../lib/refresh";
import { trpc } from "../lib/trpc";
import { colors } from "../constants/Colors";
import { showErrorToast } from "../lib/toast";
import { useCurrentFlock } from "../providers/CurrentFlockProvider";

interface Breed {
  id: string;
  name: string | null;
  breed: string;
  averageProduction: number;
}

interface LogEggsModalProps {
  visible: boolean;
  onClose: () => void;
  flockId: string;
  breeds: Breed[];
}

export default function LogEggsModal({ visible, onClose, flockId, breeds }: LogEggsModalProps) {
  const today = useToday();
  // A calendar day. The modal stays mounted while hidden, so each opening starts again from today.
  const [date, setDate] = React.useState<DateOnly>(today);
  const [count, setCount] = React.useState(0);
  const [breedId, setBreedId] = React.useState<string | undefined>(undefined);
  const [notes, setNotes] = React.useState("");
  const [showDatePicker, setShowDatePicker] = React.useState(false);

  const utils = trpc.useContext();
  const { beginSave } = useCurrentFlock();
  const [saving, setSaving] = React.useState(false);
  // The save in flight, if any. Each save holds its own token, so a finishing save never clears a newer one.
  const inFlight = React.useRef<object | null>(null);
  const createLog = trpc.logs.createLog.useMutation();

  // The form cannot be closed while the request is in flight.
  const close = () => {
    if (saving) return;
    onClose();
  };

  const resetForm = () => {
    setCount(0);
    setBreedId(undefined);
    setNotes("");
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
    // The target (flock, day, values) is captured now and the result applies only to it.
    const input = {
      flockId,
      date,
      count,
      breedId,
      notes: notes || undefined,
    };
    const token = {};
    inFlight.current = token;
    const release = beginSave();
    setSaving(true);
    setShowDatePicker(false);
    try {
      await createLog.mutateAsync(input);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // Never rejects. The form closes once the day's totals are re-read; the save lock covers the rest.
      const { rest } = await refreshAfterLog(utils, input.flockId, input.date);
      if (inFlight.current === token) {
        inFlight.current = null;
        setSaving(false);
      }
      onClose();
      await rest;
    } catch {
      // Keep every value and stay open.
      showErrorToast("Failed to log eggs");
    } finally {
      if (inFlight.current === token) {
        inFlight.current = null;
        setSaving(false);
      }
      release();
    }
  };

  const increment = () => {
    if (inFlight.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCount((c) => c + 1);
  };

  const decrement = () => {
    if (inFlight.current) return;
    if (count > 0) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setCount((c) => Math.max(0, c - 1));
    }
  };

  const productiveBreeds = breeds.filter((b) => b.averageProduction > 0);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.header}>
          <TouchableOpacity onPress={close} disabled={saving} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityLabel="Cancel" accessibilityRole="button">
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Log Eggs</Text>
          <TouchableOpacity onPress={handleSubmit} disabled={saving} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityLabel={`Log ${count} egg${count !== 1 ? "s" : ""}`} accessibilityRole="button" accessibilityState={{ disabled: saving, busy: saving }}>
            {saving ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.headerAction}>Log</Text>}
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

          {/* Count — Mobile-native stepper */}
          <Text style={styles.label}>Egg Count</Text>
          <View style={styles.stepper}>
            <TouchableOpacity
              style={[styles.stepperButton, (count === 0 || saving) && styles.stepperButtonDisabled]}
              onPress={decrement}
              disabled={count === 0 || saving}
              activeOpacity={0.6}
              accessibilityLabel="Decrease egg count"
              accessibilityRole="button"
            >
              <Text style={[styles.stepperButtonText, count === 0 && styles.stepperButtonTextDisabled]}>-</Text>
            </TouchableOpacity>
            <View style={styles.stepperValue}>
              <Text style={styles.stepperCount}>{count}</Text>
              <Text style={styles.stepperUnit}>eggs</Text>
            </View>
            <TouchableOpacity style={[styles.stepperButton, saving && styles.stepperButtonDisabled]} onPress={increment} disabled={saving} activeOpacity={0.6} accessibilityLabel="Increase egg count" accessibilityRole="button" accessibilityState={{ disabled: saving }}>
              <Text style={styles.stepperButtonText}>+</Text>
            </TouchableOpacity>
          </View>

          {/* Breed Selector */}
          {productiveBreeds.length > 0 ? (
            <>
              <Text style={styles.label}>Breed (optional)</Text>
              <View style={styles.breedSelector}>
                <TouchableOpacity
                  style={[styles.breedChip, !breedId && styles.breedChipActive]}
                  onPress={editable(() => { Haptics.selectionAsync(); setBreedId(undefined); })}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityState={{ selected: !breedId, disabled: saving }}
                >
                  <Text style={[styles.breedChipText, !breedId && styles.breedChipTextActive]}>All</Text>
                </TouchableOpacity>
                {productiveBreeds.map((breed) => (
                  <TouchableOpacity
                    key={breed.id}
                    style={[styles.breedChip, breedId === breed.id && styles.breedChipActive]}
                    onPress={editable(() => { Haptics.selectionAsync(); setBreedId(breed.id); })}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityState={{ selected: breedId === breed.id, disabled: saving }}
                  >
                    <Text style={[styles.breedChipText, breedId === breed.id && styles.breedChipTextActive]}>
                      {breed.name || breed.breed}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          ) : null}

          {/* Notes */}
          <Text style={styles.label}>Notes (optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={3}
            placeholder="Any notes..."
            value={notes}
            onChangeText={editable(setNotes)}
            editable={!saving}
            placeholderTextColor={colors.gray[400]}
            accessibilityLabel="Notes"
          />
        </ScrollView>

      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16, borderBottomWidth: 1, borderBottomColor: colors.gray[200] },
  cancelText: { fontSize: 16, color: colors.primary },
  headerTitle: { fontSize: 18, fontWeight: "600", color: colors.gray[900] },
  headerAction: { fontSize: 16, fontWeight: "600", color: colors.primary },
  form: { flex: 1 },
  formContent: { padding: 16, gap: 8 },
  label: { fontSize: 14, fontWeight: "500", color: colors.gray[700], marginTop: 8 },
  dateButton: { backgroundColor: colors.white, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: colors.gray[200] },
  dateButtonText: { fontSize: 16, color: colors.gray[800] },
  disabled: { opacity: 0.5 },
  doneButton: { alignSelf: "flex-end", paddingVertical: 8, paddingHorizontal: 16 },
  doneButtonText: { fontSize: 16, color: colors.primary, fontWeight: "500" },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 24, paddingVertical: 16 },
  stepperButton: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, justifyContent: "center", alignItems: "center", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  stepperButtonDisabled: { backgroundColor: colors.gray[200] },
  stepperButtonText: { fontSize: 28, fontWeight: "600", color: colors.white, marginTop: -2 },
  stepperButtonTextDisabled: { color: colors.gray[400] },
  stepperValue: { alignItems: "center", minWidth: 80 },
  stepperCount: { fontSize: 48, fontWeight: "700", color: colors.primary },
  stepperUnit: { fontSize: 14, color: colors.gray[500], marginTop: -4 },
  input: { backgroundColor: colors.white, borderRadius: 12, padding: 16, fontSize: 16, borderWidth: 1, borderColor: colors.gray[200], color: colors.gray[900] },
  textArea: { minHeight: 80, textAlignVertical: "top" },
  breedSelector: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  breedChip: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.gray[200] },
  breedChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  breedChipText: { fontSize: 14, color: colors.gray[700] },
  breedChipTextActive: { color: colors.white },
});
