"use client";

import {
  eggsPerYearLabel,
  fetchAfterSave,
  parseEggsPerYear,
  refreshAfterBreedChange,
  type BreedCreateInput,
  type BreedUpdateInput,
  type FlockBreed,
} from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import toast from "react-hot-toast";
import { isAlreadyDeleted } from "../../../lib/screens/history-query";
import {
  breedFormFrom,
  breedPhotoTarget,
  breedSubmission,
  createBreedSaveFlow,
  createSubmitGuard,
  editYearText,
  type BreedFormState,
  type BreedSaveState,
} from "../../../lib/screens/flock-forms";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { OutlineButton, PrimaryButton } from "../ui/Buttons";
import { ConfirmDialog, HsDialog } from "../ui/HsDialog";
import { FieldError, FIELD_HINT, FIELD_LABEL, TEXT_INPUT } from "./fields";
import { PhotoField, usePhotoUpload } from "./PhotoField";

const MESSAGES = {
  breed: "Enter the breed.",
  count: "Enter a whole number of hens.",
  rate: "Enter eggs per year, like 280 or 250–300.",
  long: "Keep each field under 255 characters.",
} as const;

type FieldKey = keyof typeof MESSAGES;
type TextKey = "name" | "breed" | "description";

const MAX_TEXT = 255;

/** Visible busy state for a button kept focusable (`aria-disabled`, not `disabled`, while busy). */
const ARIA_DISABLED = "aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

const GONE_ELSEWHERE =
  "That breed isn't in this flock's list any more (it was deleted in another window), so your change isn't shown.";

function breedLabel(b: FlockBreed): string {
  return b.name && b.name.trim() !== "" ? b.name.trim() : b.breed;
}

/**
 * Add breed (`breed` null) or edit breed. Laying rate is entered as typical eggs per year; an untouched field keeps
 * the stored per-day rate exactly. An edit's save is checked against a fresh read of the flock's breeds, since the
 * server accepts a write to a breed deleted in another window.
 */
export function BreedDialog({
  open,
  onOpenChange,
  flockId,
  userId,
  breed,
  returnFocusTo,
  focusAfterDelete,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  flockId: string;
  userId: string;
  breed: FlockBreed | null;
  returnFocusTo?: () => HTMLElement | null | undefined;
  /** Where focus goes after a delete (the opener's row is gone): the Breeds card's "Add breed" button. */
  focusAfterDelete?: () => HTMLElement | null | undefined;
}) {
  const [locked, setLocked] = useState(false);
  /** The edited row is gone (deleted here, or found deleted elsewhere): focus can't return to it. */
  const rowGone = useRef(false);
  useEffect(() => {
    if (open) rowGone.current = false;
  }, [open]);
  const focusTarget = () => (rowGone.current ? focusAfterDelete?.() : returnFocusTo?.());

  return (
    <HsDialog
      open={open}
      onOpenChange={onOpenChange}
      title={breed ? "Edit breed" : "Add breed"}
      closeDisabled={locked}
      returnFocusTo={focusTarget}
    >
      {/* Content unmounts on close, so every opening starts fresh (and gets a new draft photo id). */}
      <BreedBody
        flockId={flockId}
        userId={userId}
        breed={breed}
        onLockChange={setLocked}
        onClose={() => onOpenChange(false)}
        onRowGone={() => {
          rowGone.current = true;
          onOpenChange(false);
        }}
        focusAfterDelete={focusAfterDelete}
      />
    </HsDialog>
  );
}

function BreedBody({
  flockId,
  userId,
  breed,
  onLockChange,
  onClose,
  onRowGone,
  focusAfterDelete,
}: {
  flockId: string;
  userId: string;
  breed: FlockBreed | null;
  onLockChange(locked: boolean): void;
  onClose(): void;
  /** Closes with focus on `focusAfterDelete` (after a delete, or a save that found the breed deleted elsewhere). */
  onRowGone(): void;
  focusAfterDelete?: () => HTMLElement | null | undefined;
}) {
  const id = useId();
  const utils = trpc.useUtils();
  const createBreed = trpc.breeds.createBreed.useMutation();
  const updateBreed = trpc.breeds.updateBreed.useMutation();
  const deleteBreed = trpc.breeds.deleteBreed.useMutation();
  const photo = usePhotoUpload();
  const [guard] = useState(createSubmitGuard);
  // One per opening: a new breed's photo keeps this path across failed saves and retries.
  const [draftId] = useState(() => crypto.randomUUID());

  const [form, setForm] = useState<BreedFormState>(() => breedFormFrom(breed ?? undefined));
  const [initialYear] = useState(() => form.yearText);
  const formRef = useRef(form);
  formRef.current = form;
  const [fieldError, setFieldError] = useState<FieldKey | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [saveState, setSaveState] = useState<BreedSaveState["kind"]>("idle");
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const justDeleted = useRef(false);
  const pending = useRef<BreedCreateInput | BreedUpdateInput | null>(null);
  const refs = {
    breed: useRef<HTMLInputElement>(null),
    count: useRef<HTMLInputElement>(null),
    rate: useRef<HTMLInputElement>(null),
    name: useRef<HTMLInputElement>(null),
    description: useRef<HTMLInputElement>(null),
  };

  const [flow] = useState(() => {
    const input = { flockId, includeDeleted: false };
    return createBreedSaveFlow({
      breedId: breed?.id ?? null,
      send: async () => {
        const payload = pending.current;
        if (!payload) throw new Error("Nothing to save.");
        if ("id" in payload) await updateBreed.mutateAsync(payload);
        else await createBreed.mutateAsync(payload);
      },
      verify: () =>
        fetchAfterSave({
          cancel: () => utils.flocks.getFlockBreeds.cancel(input),
          fetch: () => utils.flocks.getFlockBreeds.fetch(input, { staleTime: 0 }),
        }),
      onChange: (s) => setSaveState(s.kind),
    });
  });

  // Outcomes after a successful send: refresh the flock's breed reads (not awaited) and close or explain.
  useEffect(() => {
    if (saveState === "saved" || saveState === "goneElsewhere" || saveState === "verifyFailed") {
      void refreshAfterBreedChange(utils, flockId);
    }
    if (saveState === "saved") {
      toast.success("Breed saved");
      onClose();
    } else if (saveState === "goneElsewhere") {
      toast(GONE_ELSEWHERE);
      onRowGone();
    }
    // Only a state change triggers these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveState]);

  const saving = waiting || saveState === "saving" || saveState === "verifying";
  const busy = saving || deleting;
  useEffect(() => onLockChange(busy || photo.uploading), [busy, photo.uploading, onLockChange]);
  useEffect(() => () => onLockChange(false), [onLockChange]);

  const clearFailure = () => setDeleteFailed(false);

  const update = (patch: Partial<BreedFormState>, clears: FieldKey | FieldKey[]) => {
    setForm((f) => ({ ...f, ...patch }));
    const keys = Array.isArray(clears) ? clears : [clears];
    if (fieldError && keys.includes(fieldError)) setFieldError(null);
    clearFailure();
  };

  const longFields = (s: BreedFormState): TextKey[] =>
    (["name", "breed", "description"] as const).filter((k) => s[k].trim().length > MAX_TEXT);

  const showError = (error: FieldKey, s: BreedFormState) => {
    setFieldError(error);
    const target = error === "long" ? longFields(s)[0] ?? "name" : error;
    refs[target].current?.focus();
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (guard.busy() || (saveState !== "idle" && saveState !== "failed")) return;
    const first = breedSubmission(form, breed, flockId, photo.uploadedRef.current);
    if (!first.ok) {
      showError(first.error, form);
      return;
    }
    await guard.run(async () => {
      setFieldError(null);
      setDeleteFailed(false);
      setWaiting(true);
      const upload = await photo.settled();
      setWaiting(false);
      if (upload === "failed") {
        // The picked photo didn't upload: send nothing; its error stays shown under the photo.
        photo.chooseRef.current?.focus();
        return;
      }
      const latest = formRef.current;
      const result = breedSubmission(latest, breed, flockId, photo.uploadedRef.current);
      if (!result.ok) {
        showError(result.error, latest);
        return;
      }
      pending.current = result.input;
      await flow.save();
    });
  }

  async function confirmDelete() {
    if (!breed) return;
    await guard.run(async () => {
      setDeleteFailed(false);
      setDeleting(true);
      try {
        await deleteBreed.mutateAsync({ id: breed.id });
      } catch (err) {
        if (!isAlreadyDeleted(err)) {
          setDeleteFailed(true);
          setDeleting(false);
          setConfirmOpen(false);
          return;
        }
      }
      void refreshAfterBreedChange(utils, flockId);
      toast.success("Breed deleted");
      justDeleted.current = true;
      setDeleting(false);
      setConfirmOpen(false);
      onRowGone();
    });
  }

  const fieldId = (k: string) => `${id}-${k}`;
  const errorId = `${id}-error`;
  const hintId = `${id}-rate-hint`;
  const isInvalid = (k: FieldKey | TextKey) => {
    if (fieldError === null) return false;
    if (fieldError === "long") return (longFields(form) as string[]).includes(k);
    return fieldError === k;
  };
  const describe = (k: FieldKey | TextKey, extra?: string) => {
    const ids = [extra, isInvalid(k) ? errorId : undefined].filter(Boolean).join(" ");
    return { "aria-invalid": isInvalid(k) || undefined, "aria-describedby": ids || undefined } as const;
  };
  const errorUnder = (k: FieldKey | TextKey) =>
    isInvalid(k) && (fieldError !== "long" || longFields(form)[0] === k) && fieldError ? (
      <FieldError id={errorId}>{MESSAGES[fieldError]}</FieldError>
    ) : null;

  // What Save would store, shown live for an existing breed.
  let storedRate: number | null = null;
  if (breed) {
    if (!form.yearEdited) storedRate = breed.averageProduction;
    else {
      const parsed = parseEggsPerYear(form.yearText);
      storedRate = parsed.ok ? parsed.perDay : null;
    }
  }

  const verifyFailed = saveState === "verifyFailed";
  const saveBlocked = busy || photo.uploading || verifyFailed;
  const label = breed ? breedLabel(breed) : "";

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="flex min-w-0 flex-col gap-3.5">
      <TextField label="Name" htmlId={fieldId("name")}>
        <input
          ref={refs.name}
          id={fieldId("name")}
          autoComplete="off"
          value={form.name}
          onChange={(e) => update({ name: e.target.value }, "long")}
          {...describe("name")}
          className={TEXT_INPUT}
        />
        {errorUnder("name")}
      </TextField>

      <TextField label="Breed" htmlId={fieldId("breed")}>
        <input
          ref={refs.breed}
          id={fieldId("breed")}
          autoComplete="off"
          value={form.breed}
          onChange={(e) => update({ breed: e.target.value }, ["breed", "long"])}
          {...describe("breed")}
          className={TEXT_INPUT}
        />
        {errorUnder("breed")}
      </TextField>

      <TextField label="Description" htmlId={fieldId("description")}>
        <input
          ref={refs.description}
          id={fieldId("description")}
          autoComplete="off"
          value={form.description}
          onChange={(e) => update({ description: e.target.value }, "long")}
          {...describe("description")}
          className={TEXT_INPUT}
        />
        {errorUnder("description")}
      </TextField>

      <TextField label="Hens" htmlId={fieldId("count")}>
        <input
          ref={refs.count}
          id={fieldId("count")}
          inputMode="numeric"
          autoComplete="off"
          value={form.countText}
          onChange={(e) => update({ countText: e.target.value }, "count")}
          {...describe("count")}
          className={`${TEXT_INPUT} tabular-nums`}
        />
        {errorUnder("count")}
      </TextField>

      <TextField label="Typical eggs per year" htmlId={fieldId("rate")}>
        <input
          ref={refs.rate}
          id={fieldId("rate")}
          autoComplete="off"
          placeholder="e.g. 250–300"
          value={form.yearText}
          onChange={(e) => {
            const text = e.target.value;
            setForm((f) => editYearText(f, text, initialYear));
            if (fieldError === "rate") setFieldError(null);
            clearFailure();
          }}
          {...describe("rate", hintId)}
          className={`${TEXT_INPUT} tabular-nums`}
        />
        <p id={hintId} className={FIELD_HINT}>
          A number or a range
        </p>
        {breed ? (
          <p aria-live="polite" className={`${FIELD_HINT} tabular-nums`}>
            {storedRate === null ? "" : `Stored as ${eggsPerYearLabel(storedRate)}`}
          </p>
        ) : null}
        {errorUnder("rate")}
      </TextField>

      <PhotoField
        label="Breed photo"
        currentUrl={photo.uploaded ?? breed?.imageUrl ?? null}
        userId={userId}
        targetId={breedPhotoTarget(breed, draftId)}
        onUploaded={photo.onUploaded}
        onBusyChange={photo.onBusyChange}
        disabled={busy}
        chooseRef={photo.chooseRef}
      />

      {saveState === "failed" ? <FieldError>Couldn&apos;t save the breed. Try again.</FieldError> : null}
      {deleteFailed ? <FieldError>Couldn&apos;t delete the breed. Try again.</FieldError> : null}

      {verifyFailed ? (
        <div className="flex min-w-0 flex-col gap-2">
          <FieldError>Saved, but couldn&apos;t check the flock&apos;s list.</FieldError>
          <div className="flex min-w-0 flex-wrap gap-2">
            <OutlineButton onClick={() => void flow.retryVerify()}>Check again</OutlineButton>
            <OutlineButton onClick={onClose}>Close</OutlineButton>
          </div>
        </div>
      ) : null}

      <PrimaryButton
        type="submit"
        aria-busy={saving || undefined}
        aria-disabled={saveBlocked || undefined}
        className={ARIA_DISABLED}
      >
        {saving ? "Saving…" : breed ? "Save breed" : "Add breed"}
      </PrimaryButton>

      {breed ? (
        <>
          <button
            type="button"
            aria-disabled={saveBlocked || undefined}
            onClick={() => {
              if (guard.busy() || photo.uploading || verifyFailed) return;
              setConfirmOpen(true);
            }}
            className={`min-h-11 self-center rounded-full px-4 text-[0.9375rem] font-semibold text-hs-warm-text ${ARIA_DISABLED} ${FOCUS_RING} ${COLOR_TRANSITION}`}
          >
            Delete breed
          </button>
          <ConfirmDialog
            open={confirmOpen}
            title={`Delete ${label}?`}
            message="Past egg logs keep its name."
            confirmLabel="Delete breed"
            busy={deleting}
            onConfirm={() => void confirmDelete()}
            onCancel={() => setConfirmOpen(false)}
            // After a delete the opener row is gone; otherwise back to "Delete breed".
            returnFocusTo={() => (justDeleted.current ? focusAfterDelete?.() : undefined)}
          />
        </>
      ) : null}
    </form>
  );
}

function TextField({ label, htmlId, children }: { label: string; htmlId: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlId} className={FIELD_LABEL}>
        {label}
      </label>
      {children}
    </div>
  );
}
