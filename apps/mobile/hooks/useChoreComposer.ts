import { choreSubmission, type ChoreFormState, type ChoreInput } from "@flocknerd/shared";
import { useRef, useState, type Dispatch, type MutableRefObject } from "react";
import { AccessibilityInfo } from "react-native";

import { choreDraftOf, type AddDrafts, type AddDraftsEvent } from "../lib/addDrafts";
import { CHORE_FIELD_MESSAGES, type ChoreField } from "../lib/choreForm";
import { refreshAfterFlockChange } from "../lib/refresh";
import { createSaveController, type SaveControllerDeps } from "../lib/saveController";
import { showErrorToast, showSuccessToast } from "../lib/toast";
import { trpc } from "../lib/trpc";
import { useCurrentFlock } from "../providers/CurrentFlockProvider";

export type ChoreTarget = { flockId: string; flockName: string };

type ChoreSendInput = ChoreInput & { flockId: string };

/** What the form registers so a field error can move focus to that field. */
export type ChoreFieldFocus = Partial<Record<ChoreField, { focus(): void } | null>>;

export type ChoreComposer = {
  form: ChoreFormState | null;
  error: ChoreField | null;
  saving: boolean;
  picker: "date" | "time" | null;
  patch(p: Partial<ChoreFormState>): void;
  setPicker(p: "date" | "time" | null): void;
  /** Readies the form for presenting; false while a save is in flight. */
  prepare(): boolean;
  /** Validates and saves; `onClose` closes whichever presenter started the save. */
  save(onClose: () => void): Promise<void>;
  /** Filled by the form: how to focus each field. */
  fields: MutableRefObject<ChoreFieldFocus>;
};

const clears: Record<keyof ChoreFormState, ChoreField | null> = {
  title: "title",
  dueDay: "due",
  dueTime: "due",
  note: "note",
  recurrence: null,
};

/**
 * The Add chore state both presenters share. The form lives in the provider's draft store (one per flock); `target`
 * is the flock the chore is added to.
 */
export function useChoreComposer(
  target: ChoreTarget | null,
  drafts: AddDrafts,
  dispatch: Dispatch<AddDraftsEvent>,
): ChoreComposer {
  const { beginSave } = useCurrentFlock();
  const utils = trpc.useUtils();
  const createTask = trpc.tasks.createTask.useMutation();

  const [error, setError] = useState<ChoreField | null>(null);
  const [picker, setPicker] = useState<"date" | "time" | null>(null);
  const [saving, setSaving] = useState(false);
  const fields = useRef<ChoreFieldFocus>({});
  // The flock and close of the save in flight, read when it succeeds.
  const inFlightTarget = useRef<{ flockId: string; onClose: () => void } | null>(null);

  const latest = useRef<Pick<SaveControllerDeps<ChoreSendInput>, "send" | "beginSave" | "refresh">>(null!);
  latest.current = {
    send: (input) => createTask.mutateAsync(input),
    beginSave,
    refresh: () => refreshAfterFlockChange(utils, inFlightTarget.current?.flockId ?? ""),
  };

  const [controller] = useState(() =>
    createSaveController<ChoreSendInput>({
      send: (input) => latest.current.send(input),
      beginSave: () => latest.current.beginSave(),
      refresh: () => latest.current.refresh(),
      onSaved: () => {
        const saved = inFlightTarget.current;
        if (saved) dispatch({ type: "savedChore", flockId: saved.flockId });
        setPicker(null);
        setError(null);
        saved?.onClose();
        showSuccessToast("Chore saved");
      },
      onError: () => showErrorToast("Couldn't save the chore. Try again."),
      setSaving: (b) => {
        setSaving(b);
        if (b) setPicker(null);
      },
    }),
  );

  const form = target ? choreDraftOf(drafts, target.flockId, () => new Date()) : null;

  return {
    form,
    error,
    saving,
    picker,
    fields,
    patch: (p) => {
      // Changes made while the save is in flight would be dropped when the draft clears, so none are taken.
      if (!target || controller.inFlight()) return;
      dispatch({ type: "patchChore", flockId: target.flockId, patch: p });
      setError((e) => (e && (Object.keys(p) as (keyof ChoreFormState)[]).some((k) => clears[k] === e) ? null : e));
    },
    setPicker: (p) => {
      if (controller.inFlight()) return;
      setPicker(p);
    },
    prepare: () => {
      if (controller.inFlight()) return false;
      setPicker(null);
      setError(null);
      return true;
    },
    save: async (onClose) => {
      if (controller.inFlight() || !target || !form) return;
      const result = choreSubmission(form);
      if (!result.ok) {
        // The typed text stays as typed, over-long included; the field says what to fix.
        setError(result.error);
        setPicker(null);
        AccessibilityInfo.announceForAccessibility(CHORE_FIELD_MESSAGES[result.error]);
        fields.current[result.error]?.focus();
        return;
      }
      setError(null);
      inFlightTarget.current = { flockId: target.flockId, onClose };
      await controller.save({ ...result.input, flockId: target.flockId });
    },
  };
}
