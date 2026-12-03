import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import DateTimePicker from "@react-native-community/datetimepicker";
import {
  addDaysDateOnly,
  dateOnlyToLocalDate,
  formatDateOnly,
  toDateOnly,
  type DateOnly,
} from "@flocknerd/shared";
import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { showErrorToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";
import { useCurrentFlock } from "../../providers/CurrentFlockProvider";
import { useTheme } from "../../providers/ThemeProvider";
import { Chip, IconButton, PrimaryButton, Sheet, type SheetHandle } from "../ui";

export type LoggedDetails = { flockId: string; date: DateOnly; count: number; totalBefore: number };

type Breed = { id: string; name: string | null; breed: string };

type LogDetailsSheetProps = {
  today: DateOnly;
  flockId: string;
  initialCount: number;
  breeds: Breed[];
  /** `refreshed` is false when the daily totals could not be re-fetched after the server confirmed the log. */
  onLogged(captured: LoggedDetails, refreshed: boolean): void;
  dayTotal(date: DateOnly): number;
};

type Draft = { count: number; date: DateOnly; breedId: string | null; notes: string };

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
};

const MAX_COUNT = 999;

const dateLabel = (date: DateOnly, today: DateOnly) =>
  date === today ? `Today, ${formatDateOnly(date, "MMM d")}` : formatDateOnly(date, "EEE, MMM d");

// Rendered inside the Sheet portal: everything arrives as props from LogDetailsSheet's body.
function DetailsForm({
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
}: FormProps) {
  const { colors, type, radius } = useTheme();
  const { count } = draft;
  const noun = count === 1 ? "egg" : "eggs";
  const pillLabel = dateLabel(draft.date, today);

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

      <View
        style={[
          styles.dateRow,
          { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.input },
        ]}
      >
        <Text style={[type.body, { color: colors.text }]}>Date</Text>
        <Pressable
          onPress={() => onTogglePicker()}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={`Date, ${pillLabel}`}
          accessibilityState={{ expanded: showPicker, disabled: saving }}
          style={[styles.datePill, { backgroundColor: colors.surfaceMuted }]}
        >
          <Text style={[type.label, { fontSize: 14, color: colors.primary }]} maxFontSizeMultiplier={1.4}>
            {pillLabel}
          </Text>
        </Pressable>
      </View>
      {showPicker ? (
        <DateTimePicker
          value={dateOnlyToLocalDate(draft.date)}
          mode="date"
          maximumDate={dateOnlyToLocalDate(today)}
          display={Platform.OS === "ios" ? "inline" : "default"}
          onChange={(event, selected) => {
            if (Platform.OS !== "ios") onTogglePicker(false);
            if (event.type === "set" && selected) onDate(toDateOnly(selected));
          }}
        />
      ) : null}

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
        <BottomSheetTextInput
          value={draft.notes}
          onChangeText={onNotes}
          editable={!saving}
          multiline
          placeholder="Optional"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Notes"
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
      </View>

      <PrimaryButton label={`Log ${count} ${noun}`} onPress={onSave} loading={saving} disabled={saving} />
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
  const inFlight = useRef(false);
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
    const next = Math.max(0, Math.min(MAX_COUNT, Math.round(n)));
    if (next === countRef.current) return;
    countRef.current = next;
    setDraft((d) => ({ ...d, count: next }));
    AccessibilityInfo.announceForAccessibility(`${next} ${next === 1 ? "egg" : "eggs"}`);
  }, []);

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
    const totalsInput = {
      flockId: captured.flockId,
      from: addDaysDateOnly(captured.date, -7),
      to: addDaysDateOnly(captured.date, 1),
    };
    inFlight.current = true;
    setSaving(true);
    const release = beginSave();
    try {
      try {
        await createLog.mutateAsync({
          flockId: captured.flockId,
          date: captured.date,
          count: captured.count,
          ...(captured.breedId ? { breedId: captured.breedId } : {}),
          ...(captured.notes ? { notes: captured.notes } : {}),
        });
      } catch {
        showErrorToast("Couldn't log eggs. Try again.");
        return;
      }
      let refreshed = true;
      try {
        // fetch (unlike invalidate) rejects when the refetch fails.
        await utils.stats.getDailyTotals.fetch(totalsInput, { staleTime: 0 });
      } catch {
        refreshed = false;
      }
      latest.current.onLogged(
        { flockId: captured.flockId, date: captured.date, count: captured.count, totalBefore: captured.totalBefore },
        refreshed,
      );
      sheet.current?.dismiss();
      // Not awaited: the save is done, so the lock and the sheet's busy state are released now.
      void Promise.all([
        utils.stats.getDailyTotals.invalidate(),
        utils.stats.getStats.invalidate(),
        utils.flocks.getFlock.invalidate(),
        utils.logs.getLogs.invalidate(),
        utils.logs.getLogsByFlock.invalidate(),
      ]).catch(() => {
        // The log is saved; stale lists refresh on their next fetch.
      });
    } finally {
      inFlight.current = false;
      setSaving(false);
      release();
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
        onDate={(date) => setDraft((d) => ({ ...d, date }))}
        onTogglePicker={(open) => setShowPicker((p) => open ?? !p)}
        onBreed={(breedId) => setDraft((d) => ({ ...d, breedId }))}
        onNotes={(notes) => setDraft((d) => ({ ...d, notes }))}
        onSave={save}
      />
    </Sheet>
  );
});

const styles = StyleSheet.create({
  form: { gap: 14 },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12 },
  count: { fontVariant: ["tabular-nums"], textAlign: "center", minWidth: 96 },
  dateRow: {
    height: 48,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 14,
    paddingRight: 6,
  },
  datePill: { minHeight: 44, paddingHorizontal: 12, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  field: { gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  notes: { minHeight: 48, borderWidth: 1, paddingHorizontal: 14, paddingTop: 13, paddingBottom: 13, textAlignVertical: "top" },
});
