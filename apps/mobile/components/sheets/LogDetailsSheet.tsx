import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { type DateOnly } from "@flocknerd/shared";
import { forwardRef, useCallback, useImperativeHandle, useRef, useState, type RefObject } from "react";
import { AccessibilityInfo, StyleSheet, Text, View, type TextInput } from "react-native";

import { showErrorToast } from "../../lib/toast";
import { refreshAfterLog } from "../../lib/refresh";
import { trpc } from "../../lib/trpc";
import { useCurrentFlock } from "../../providers/CurrentFlockProvider";
import { useTheme } from "../../providers/ThemeProvider";
import { Chip, IconButton, PrimaryButton, Sheet, type SheetHandle } from "../ui";
import { DateRow } from "./DateRow";

export type LoggedDetails = { flockId: string; date: DateOnly; count: number; totalBefore: number };

export type Breed = { id: string; name: string | null; breed: string };

type LogDetailsSheetProps = {
  today: DateOnly;
  flockId: string;
  initialCount: number;
  breeds: Breed[];
  /** `refreshed` is false when the daily totals could not be re-fetched after the server confirmed the log. */
  onLogged(captured: LoggedDetails, refreshed: boolean): void;
  dayTotal(date: DateOnly): number;
};

export type Draft = { count: number; date: DateOnly; breedId: string | null; notes: string };

type FormProps = {
  draft: Draft;
  today: DateOnly;
  breeds: Breed[];
  saving: boolean;
  showPicker: boolean;
  onCount(n: number): void;
  onDate(d: DateOnly): void;
  onTogglePicker(open?: boolean): void;
  onBreed(id: string | null): void;
  onNotes(text: string): void;
  onSave(): void;
  /** The button's label; defaults to "Log N eggs". */
  submitLabel?: string;
  /** Disables the button without showing it as busy (e.g. while the breeds load). */
  saveDisabled?: boolean;
  /** Shown under the notes and set as their hint. */
  notesError?: string | null;
  /** So a notes error can move focus to the field. */
  notesRef?: RefObject<TextInput | null>;
};

export const MAX_COUNT = 999;

// Takes React Native's TextInput props and forwards its ref; typed as one so `notesRef` lines up.
const NotesInput = BottomSheetTextInput as unknown as typeof TextInput;

// Rendered inside the Sheet portal: everything arrives as props from LogDetailsSheet's body.
export function DetailsForm({
  draft,
  today,
  breeds,
  saving,
  showPicker,
  onCount,
  onDate,
  onTogglePicker,
  onBreed,
  onNotes,
  onSave,
  submitLabel,
  saveDisabled = false,
  notesError = null,
  notesRef,
}: FormProps) {
  const { colors, type, radius } = useTheme();
  const { count } = draft;
  const noun = count === 1 ? "egg" : "eggs";

  return (
    <View style={styles.form}>
      <View style={styles.stepper}>
        <IconButton
          icon="minus"
          size={44}
          onPress={() => onCount(count - 1)}
          disabled={saving || count <= 0}
          accessibilityLabel="One fewer egg"
        />
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Eggs"
          accessibilityValue={{ text: `${count} ${noun}` }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => {
            if (saving) return;
            onCount(count + (e.nativeEvent.actionName === "increment" ? 1 : -1));
          }}
        >
          <Text style={[type.bigNumber, styles.count, { color: colors.text }]} maxFontSizeMultiplier={1.2}>
            {count}
          </Text>
        </View>
        <IconButton
          icon="plus"
          size={44}
          onPress={() => onCount(count + 1)}
          disabled={saving || count >= MAX_COUNT}
          accessibilityLabel="One more egg"
        />
      </View>

      <DateRow
        date={draft.date}
        today={today}
        disabled={saving}
        showPicker={showPicker}
        onDate={onDate}
        onTogglePicker={onTogglePicker}
      />

      {breeds.length > 0 ? (
        <View style={styles.field}>
          <Text style={[type.label, { color: colors.textAccent }]}>Breed</Text>
          <View style={styles.chips}>
            {breeds.map((b) => {
              const selected = draft.breedId === b.id;
              return (
                <Chip
                  key={b.id}
                  label={b.name || b.breed}
                  selected={selected}
                  disabled={saving}
                  onPress={() => onBreed(selected ? null : b.id)}
                />
              );
            })}
          </View>
        </View>
      ) : null}

      <View style={styles.field}>
        <Text style={[type.label, { color: colors.textAccent }]}>Notes</Text>
        <NotesInput
          ref={notesRef}
          value={draft.notes}
          onChangeText={onNotes}
          editable={!saving}
          multiline
          placeholder="Optional"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Notes"
          accessibilityHint={notesError ?? undefined}
          maxFontSizeMultiplier={1.4}
          style={[
            type.body,
            styles.notes,
            {
              fontSize: 16,
              color: colors.text,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radius.input,
            },
          ]}
        />
        {notesError ? (
          <Text style={[type.body, styles.error, { color: colors.warmText }]} maxFontSizeMultiplier={1.4}>
            {notesError}
          </Text>
        ) : null}
      </View>

      <PrimaryButton
        label={submitLabel ?? `Log ${count} ${noun}`}
        onPress={onSave}
        loading={saving}
        disabled={saving || saveDisabled}
      />
    </View>
  );
}

export const LogDetailsSheet = forwardRef<SheetHandle, LogDetailsSheetProps>(function LogDetailsSheet(
  { today, flockId, initialCount, breeds, onLogged, dayTotal },
  ref,
) {
  const { beginSave } = useCurrentFlock();
  const utils = trpc.useUtils();
  const createLog = trpc.logs.createLog.useMutation();
  const sheet = useRef<SheetHandle>(null);

  const [draft, setDraft] = useState<Draft>({ count: 0, date: today, breedId: null, notes: "" });
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  // The save in flight, if any. Each save holds its own token, so a finishing save never clears a newer one.
  const inFlight = useRef<object | null>(null);
  const countRef = useRef(0);

  // Latest values for the imperative handle and the async save.
  const latest = useRef({ initialCount, today, onLogged, dayTotal });
  latest.current = { initialCount, today, onLogged, dayTotal };

  useImperativeHandle(
    ref,
    () => ({
      present: () => {
        if (inFlight.current) return;
        // Every presentation starts a fresh draft.
        setDraft({
          count: Math.max(0, Math.min(MAX_COUNT, Math.round(latest.current.initialCount))),
          date: latest.current.today,
          breedId: null,
          notes: "",
        });
        countRef.current = Math.max(0, Math.min(MAX_COUNT, Math.round(latest.current.initialCount)));
        setShowPicker(false);
        sheet.current?.present();
      },
      dismiss: () => sheet.current?.dismiss(),
    }),
    [],
  );

  const setCount = useCallback((n: number) => {
    // Changes made while the save is in flight would be dropped when the sheet closes, so none are taken.
    if (inFlight.current) return;
    const next = Math.max(0, Math.min(MAX_COUNT, Math.round(n)));
    if (next === countRef.current) return;
    countRef.current = next;
    setDraft((d) => ({ ...d, count: next }));
    AccessibilityInfo.announceForAccessibility(`${next} ${next === 1 ? "egg" : "eggs"}`);
  }, []);

  const edit = (patch: Partial<Omit<Draft, "count">>) => {
    if (inFlight.current) return;
    setDraft((d) => ({ ...d, ...patch }));
  };

  const save = async () => {
    if (inFlight.current) return;
    // The target is captured now; the result applies only to it.
    const captured = {
      flockId,
      date: draft.date,
      count: draft.count,
      // Only a breed that still exists is sent.
      breedId: draft.breedId && breeds.some((b) => b.id === draft.breedId) ? draft.breedId : null,
      notes: draft.notes.trim(),
      totalBefore: latest.current.dayTotal(draft.date),
    };
    const token = {};
    inFlight.current = token;
    setSaving(true);
    setShowPicker(false);
    const release = beginSave();
    let ok = false;
    try {
      try {
        await createLog.mutateAsync({
          flockId: captured.flockId,
          date: captured.date,
          count: captured.count,
          ...(captured.breedId ? { breedId: captured.breedId } : {}),
          ...(captured.notes ? { notes: captured.notes } : {}),
        });
        ok = true;
      } catch {
        showErrorToast("Couldn't log eggs. Try again.");
        return;
      }
      // A fresh read of the logged day's totals; success shows as soon as it is done. The rest of the refresh
      // never rejects and is covered by the save lock only.
      const { refreshed, rest } = await refreshAfterLog(utils, captured.flockId, captured.date);
      latest.current.onLogged(
        { flockId: captured.flockId, date: captured.date, count: captured.count, totalBefore: captured.totalBefore },
        refreshed,
      );
      sheet.current?.dismiss();
      if (inFlight.current === token) {
        inFlight.current = null;
        setSaving(false);
      }
      await rest;
    } finally {
      if (inFlight.current === token) {
        inFlight.current = null;
        setSaving(false);
      }
      release(ok ? "ok" : "failed");
    }
  };

  return (
    <Sheet ref={sheet} title="Add details" busy={saving} onDismiss={() => setShowPicker(false)}>
      <DetailsForm
        draft={draft}
        today={today}
        breeds={breeds}
        saving={saving}
        showPicker={showPicker}
        onCount={setCount}
        onDate={(date) => edit({ date })}
        onTogglePicker={(open) => setShowPicker((p) => open ?? !p)}
        onBreed={(breedId) => edit({ breedId })}
        onNotes={(notes) => edit({ notes })}
        onSave={save}
      />
    </Sheet>
  );
});

const styles = StyleSheet.create({
  form: { gap: 14 },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12 },
  count: { fontVariant: ["tabular-nums"], textAlign: "center", minWidth: 96 },
  field: { gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  error: { fontSize: 14 },
  notes: { minHeight: 48, borderWidth: 1, paddingHorizontal: 14, paddingTop: 13, paddingBottom: 13, textAlignVertical: "top" },
});
