import { EGG_COUNT_MAX, type DateOnly } from "@flocknerd/shared";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from "react";
import { AccessibilityInfo, type TextInput } from "react-native";

import {
  LOG_NOTES_MESSAGE,
  breedsStateOf,
  canSaveLogEdit,
  editableBreeds,
  logEditDraft,
  logNotesError,
  logUpdateInput,
  type BreedsState,
  type LogEditTarget,
} from "../../lib/logEdit";
import { cancelHistory, patchHistoryRow, pendingHistoryEdits } from "../../lib/historyEdits";
import { createLogEditSaver } from "../../lib/logEditSave";
import { refreshAfterLog } from "../../lib/refresh";
import { showErrorToast, showSuccessToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";
import { useCurrentFlock } from "../../providers/CurrentFlockProvider";
import { Sheet, type SheetHandle } from "../ui";
import { DetailsForm, type Draft } from "./LogDetailsSheet";

export type EditLogSheetHandle = { present(t: LogEditTarget): void };

type EditLogSheetProps = {
  today: DateOnly;
  /** True from Save until History's refresh after it settles; `present` is ignored meanwhile. */
  onLockedChange?(locked: boolean): void;
};

/** Edits a saved egg log. The breed stays the log's own unless a chip changes it, whatever the breed list does. */
export const EditLogSheet = forwardRef<EditLogSheetHandle, EditLogSheetProps>(function EditLogSheet(
  { today, onLockedChange },
  ref,
) {
  const { beginSave } = useCurrentFlock();
  const utils = trpc.useUtils();
  const queryClient = useQueryClient();
  const updateLog = trpc.logs.updateLog.useMutation();
  const sheet = useRef<SheetHandle>(null);
  const notesRef = useRef<TextInput>(null);

  const [target, setTarget] = useState<LogEditTarget | null>(null);
  const [draft, setDraft] = useState<Draft>(() => ({ count: 0, date: today, breedId: null, notes: "" }));
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notesError, setNotesError] = useState(false);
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
  const latest = useRef({ target, draft, breedsState, beginSave, utils, queryClient, updateLog, onLockedChange });
  latest.current = { target, draft, breedsState, beginSave, utils, queryClient, updateLog, onLockedChange };

  // One saver for the sheet's life: its tokens are the synchronous one-request-per-press guard and the edit lock.
  const [saver] = useState(() =>
    createLogEditSaver({
      update: (input) => latest.current.updateLog.mutateAsync(input),
      beginSave: () => latest.current.beginSave(),
      refresh: (flockId, days) => refreshAfterLog(latest.current.utils, flockId, days),
      cancelHistory: (flockId) => cancelHistory(latest.current.queryClient, "egg", flockId),
      markPending: (flockId, id, moved) => pendingHistoryEdits.mark("egg", flockId, id, moved),
      applySaved: (flockId, item) => patchHistoryRow(latest.current.queryClient, "egg", flockId, item),
      onSaved: () => {
        sheet.current?.dismiss();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showSuccessToast("Egg log saved");
      },
      onDeleted: () => {
        showErrorToast("That egg log was deleted.");
        sheet.current?.dismiss();
      },
      // The edit stays as typed for another try.
      onFailed: () => showErrorToast("Couldn't save the egg log. Try again."),
      setSaving,
      setLocked: (b) => latest.current.onLockedChange?.(b),
    }),
  );

  useImperativeHandle(
    ref,
    () => ({
      present: (t) => {
        // Not while saving, nor over History rows still being re-read after the last save.
        if (saver.locked()) return;
        const fresh = logEditDraft(t);
        setTarget(t);
        setDraft(fresh);
        countRef.current = fresh.count;
        setNotesError(false);
        setShowPicker(false);
        sheet.current?.present();
      },
    }),
    [saver],
  );

  const setCount = useCallback((n: number) => {
    // Changes made while the save is in flight would be lost when the sheet closes, so none are taken.
    if (saver.inFlight()) return;
    const next = Math.max(0, Math.min(EGG_COUNT_MAX, Math.round(n)));
    if (next === countRef.current) return;
    countRef.current = next;
    setDraft((d) => ({ ...d, count: next }));
    AccessibilityInfo.announceForAccessibility(`${next} ${next === 1 ? "egg" : "eggs"}`);
  }, [saver]);

  const edit = (patch: Partial<Omit<Draft, "count">>) => {
    if (saver.inFlight()) return;
    setDraft((d) => ({ ...d, ...patch }));
    if (patch.notes !== undefined) setNotesError(false);
  };

  const save = async () => {
    const { target: t, draft: d, breedsState: state } = latest.current;
    // Synchronous checks: one request per press, and none until the target flock's breeds have settled.
    if (!t || saver.inFlight() || !canSaveLogEdit(state, false)) return;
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
    setShowPicker(false);
    await saver.save(t, input);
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
