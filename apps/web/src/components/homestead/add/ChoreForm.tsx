"use client";

import { RECURRENCE_CHOICES } from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { createNewTask, deleteTask, updateTask } from "../../../actions/tasks.actions";
import {
  choreFormFromTask,
  choreSubmission,
  choreUpdateInput,
  newChoreForm,
  type ChoreFormState,
  type EditableTask,
} from "../../../lib/screens/add-forms";
import type { SaveLock } from "../../../lib/screens/save-lock";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { PrimaryButton } from "../ui/Buttons";
import { Chip } from "../ui/Chip";
import { ConfirmDialog } from "../ui/HsDialog";
import { DATE_PILL, FieldError, FIELD_LABEL, TEXT_INPUT } from "../flock/fields";

const MESSAGES = {
  title: "Give the chore a name.",
  due: "Pick a due date and time.",
  note: "Keep the note under 255 characters.",
} as const;

type FieldKey = keyof typeof MESSAGES;

/**
 * New chore (`task` absent) or edit chore. Edits carry the task's status and completion through
 * unchanged, and offer Delete behind a confirmation.
 */
export function ChoreForm({
  flockId,
  task,
  onSaved,
  onDeleted,
  saveLock,
}: {
  flockId: string;
  task?: EditableTask;
  onSaved(): void;
  /** After a confirmed delete; defaults to `onSaved`. */
  onDeleted?(): void;
  /** The dialog-wide lock: one save in flight across its forms. */
  saveLock: SaveLock;
}) {
  const id = useId();
  const router = useRouter();
  const utils = trpc.useUtils();

  const [form, setForm] = useState<ChoreFormState>(() => (task ? choreFormFromTask(task) : newChoreForm(new Date())));
  const [fieldError, setFieldError] = useState<FieldKey | null>(null);
  const [failure, setFailure] = useState<"save" | "delete" | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const inFlight = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const dayRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  const update = (patch: Partial<ChoreFormState>, clears?: FieldKey) => {
    setForm((f) => ({ ...f, ...patch }));
    if (clears && fieldError === clears) setFieldError(null);
    setFailure(null);
  };

  /** False when another form in the dialog is saving: don't start. */
  const begin = (set: (v: boolean) => void) => {
    if (!saveLock.acquire()) return false;
    inFlight.current = true;
    set(true);
    return true;
  };
  const end = (set: (v: boolean) => void) => {
    inFlight.current = false;
    set(false);
    saveLock.release();
  };

  const refresh = () => {
    void utils.flocks.getFlock.invalidate({ flockId });
    router.refresh();
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    const result = choreSubmission(form);
    if (!result.ok) {
      setFieldError(result.error);
      ({ title: titleRef, due: dayRef, note: noteRef })[result.error].current?.focus();
      return;
    }
    if (!begin(setSaving)) return;
    setFieldError(null);
    setFailure(null);
    try {
      if (task) await updateTask(choreUpdateInput(task, result.input));
      else await createNewTask({ ...result.input, flockId });
    } catch {
      setFailure("save");
      end(setSaving);
      requestAnimationFrame(() => submitRef.current?.focus());
      return;
    }
    refresh();
    toast.success("Chore saved");
    if (!task) setForm(newChoreForm(new Date()));
    end(setSaving);
    onSaved();
  }

  async function confirmDelete() {
    if (!task || inFlight.current) return;
    if (!begin(setDeleting)) return;
    setFailure(null);
    try {
      await deleteTask({ taskId: task.id });
    } catch {
      setFailure("delete");
      end(setDeleting);
      setConfirmOpen(false);
      return;
    }
    refresh();
    toast.success("Chore deleted");
    end(setDeleting);
    setConfirmOpen(false);
    (onDeleted ?? onSaved)();
  }

  const titleId = `${id}-title`;
  const repeatsId = `${id}-repeats`;
  const dueLabelId = `${id}-due`;
  const noteId = `${id}-note`;
  const errorId = (k: FieldKey) => `${id}-${k}-error`;
  const invalid = (k: FieldKey) =>
    fieldError === k ? ({ "aria-invalid": true, "aria-describedby": errorId(k) } as const) : {};
  const busy = saving || deleting;

  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-3.5">
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={titleId} className={FIELD_LABEL}>
          Chore
        </label>
        <input
          ref={titleRef}
          id={titleId}
          autoComplete="off"
          value={form.title}
          onChange={(e) => update({ title: e.target.value }, "title")}
          {...invalid("title")}
          className={`${TEXT_INPUT} min-h-[3.25rem] text-lg font-semibold`}
        />
        {fieldError === "title" ? <FieldError id={errorId("title")}>{MESSAGES.title}</FieldError> : null}
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <div id={repeatsId} className={FIELD_LABEL}>
          Repeats
        </div>
        <div role="group" aria-labelledby={repeatsId} className="flex min-w-0 flex-wrap gap-2">
          {RECURRENCE_CHOICES.map((c) => (
            <Chip
              key={c.label}
              label={c.label}
              selected={form.recurrence === c.value}
              onClick={() => update({ recurrence: c.value })}
            />
          ))}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <div
          role="group"
          aria-labelledby={dueLabelId}
          className="flex min-h-[3.25rem] min-w-0 flex-wrap items-center justify-between gap-2 rounded-[14px] border border-hs-border bg-hs-surface py-1 pl-3.5 pr-1.5"
        >
          <span id={dueLabelId} className="min-w-0 text-[0.9375rem] font-medium text-hs-text">
            First due
          </span>
          <div className="flex min-w-0 flex-wrap gap-1.5">
            <input
              ref={dayRef}
              type="date"
              aria-label="Due date"
              value={form.dueDay}
              onChange={(e) => update({ dueDay: e.target.value }, "due")}
              {...invalid("due")}
              className={DATE_PILL}
            />
            <input
              type="time"
              aria-label="Due time"
              value={form.dueTime}
              onChange={(e) => update({ dueTime: e.target.value }, "due")}
              {...invalid("due")}
              className={DATE_PILL}
            />
          </div>
        </div>
        {fieldError === "due" ? <FieldError id={errorId("due")}>{MESSAGES.due}</FieldError> : null}
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={noteId} className={FIELD_LABEL}>
          Note
        </label>
        <input
          ref={noteRef}
          id={noteId}
          autoComplete="off"
          placeholder="Optional"
          value={form.note}
          onChange={(e) => update({ note: e.target.value }, "note")}
          {...invalid("note")}
          className={TEXT_INPUT}
        />
        {fieldError === "note" ? <FieldError id={errorId("note")}>{MESSAGES.note}</FieldError> : null}
      </div>

      {failure === "save" ? <FieldError>Couldn&apos;t save the chore. Try again.</FieldError> : null}
      {failure === "delete" ? <FieldError>Couldn&apos;t delete the chore. Try again.</FieldError> : null}

      <PrimaryButton ref={submitRef} type="submit" busy={saving} disabled={deleting}>
        {saving ? "Saving…" : "Save chore"}
      </PrimaryButton>

      {task ? (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmOpen(true)}
            className={`min-h-11 self-center rounded-full px-4 text-[0.9375rem] font-semibold text-hs-warm-text disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING} ${COLOR_TRANSITION}`}
          >
            Delete chore
          </button>
          <ConfirmDialog
            open={confirmOpen}
            title="Delete chore?"
            message={`“${task.title}” will be removed from this flock.`}
            confirmLabel="Delete"
            busy={deleting}
            onConfirm={() => void confirmDelete()}
            onCancel={() => setConfirmOpen(false)}
          />
        </>
      ) : null}
    </form>
  );
}
