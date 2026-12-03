import { type DateOnly } from "@flocknerd/shared";
import * as Haptics from "expo-haptics";
import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from "react";
import { AccessibilityInfo, type TextInput } from "react-native";

import {
  LOG_NOTES_MESSAGE,
  breedsStateOf,
  canSaveLogEdit,
  editableBreeds,
  logEditDraft,
  logEditFailure,
  logEditRefreshDays,
  logNotesError,
  logUpdateInput,
  type BreedsState,
  type LogEditTarget,
} from "../../lib/logEdit";
import { refreshAfterLog } from "../../lib/refresh";
import { showErrorToast, showSuccessToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";
import { useCurrentFlock } from "../../providers/CurrentFlockProvider";
import { Sheet, type SheetHandle } from "../ui";
import { DetailsForm, MAX_COUNT, type Draft } from "./LogDetailsSheet";

export type EditLogSheetHandle = { present(t: LogEditTarget): void };

type EditLogSheetProps = { today: DateOnly };

/** Edits a saved egg log. The breed stays the log's own unless a chip changes it, whatever the breed list does. */
export const EditLogSheet = forwardRef<EditLogSheetHandle, EditLogSheetProps>(function EditLogSheet({ today }, ref) {
  const { beginSave } = useCurrentFlock();
  const utils = trpc.useUtils();
  const updateLog = trpc.logs.updateLog.useMutation();
  const sheet = useRef<SheetHandle>(null);
  const notesRef = useRef<TextInput>(null);

  const [target, setTarget] = useState<LogEditTarget | null>(null);
  const [draft, setDraft] = useState<Draft>(() => ({ count: 0, date: today, breedId: null, notes: "" }));
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notesError, setNotesError] = useState(false);
  // The save in flight, if any. Each save holds its own token, so a finishing save never clears a newer one.
  const inFlight = useRef<object | null>(null);
  const countRef = useRef(0);

  // Always the target flock's breeds, deleted ones included so the log's own breed still shows.
  const breedsQuery = trpc.flocks.getFlockBreeds.useQuery(
    { flockId: target?.flockId ?? "", includeDeleted: true },
    // One retry: Save waits on this query, and a failure lets the edit go on with the breed untouched.
    { enabled: !!target, retry: 1 },
  );
  const breedsState: BreedsState = breedsStateOf(breedsQuery);
  const all = breedsQuery.data?.map((b) => ({ id: b.id, name: b.label, breed: b.label, deleted: b.deleted }));
  const breeds = editableBreeds(all, target?.breedId ?? null);

  // Latest values for the imperative handle and the async save.
  const latest = useRef({ target, draft, breedsState });
  latest.current = { target, draft, breedsState };

  useImperativeHandle(
    ref,
    () => ({
      present: (t) => {
        if (inFlight.current) return;
        const fresh = logEditDraft(t);
        setTarget(t);
        setDraft(fresh);
        countRef.current = fresh.count;
        setNotesError(false);
        setShowPicker(false);
        sheet.current?.present();
      },
    }),
    [],
  );

  const setCount = useCallback((n: number) => {
    // Changes made while the save is in flight would be lost when the sheet closes, so none are taken.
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
    if (patch.notes !== undefined) setNotesError(false);
  };

  const save = async () => {
    const { target: t, draft: d, breedsState: state } = latest.current;
    // Synchronous checks: one request per press, and none until the target flock's breeds have settled.
    if (!t || inFlight.current || !canSaveLogEdit(state, false)) return;
    if (logNotesError(d) !== null) {
      // The text stays as typed; the field says what to fix.
      setNotesError(true);
      setShowPicker(false);
      AccessibilityInfo.announceForAccessibility(LOG_NOTES_MESSAGE);
      notesRef.current?.focus();
      return;
    }
    const input = logUpdateInput(t, d);
    if (!input) return;
    const token = {};
    inFlight.current = token;
    setSaving(true);
    setShowPicker(false);
    const release = beginSave();
    let ok = false;
    const done = () => {
      if (inFlight.current === token) {
        inFlight.current = null;
        setSaving(false);
      }
    };
    try {
      try {
        await updateLog.mutateAsync(input);
        ok = true;
      } catch (e) {
        if (logEditFailure(e) === "deleted") {
          showErrorToast("That egg log was deleted.");
          done();
          sheet.current?.dismiss();
          const { rest } = await refreshAfterLog(utils, t.flockId, t.date);
          await rest;
          return;
        }
        // The edit stays as typed for another try.
        showErrorToast("Couldn't save the egg log. Try again.");
        return;
      }
      const days = logEditRefreshDays(t.date, input.date);
      const rests: Promise<void>[] = [];
      for (const day of days) {
        const { rest } = await refreshAfterLog(utils, t.flockId, day);
        rests.push(rest);
      }
      done();
      sheet.current?.dismiss();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showSuccessToast("Egg log saved");
      await Promise.all(rests);
    } finally {
      done();
      release(ok ? "ok" : "failed");
    }
  };

  return (
    <Sheet ref={sheet} title="Edit egg log" busy={saving} onDismiss={() => setShowPicker(false)}>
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
        submitLabel="Save changes"
        saveDisabled={!canSaveLogEdit(breedsState, saving)}
        notesError={notesError ? LOG_NOTES_MESSAGE : null}
        notesRef={notesRef}
      />
    </Sheet>
  );
});
