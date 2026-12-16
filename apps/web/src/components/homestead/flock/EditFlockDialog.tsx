"use client";

import { latitudeForZip, refreshAfterFlockChange } from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { deleteFlock, updateFlock } from "../../../actions/flocks.actions";
import {
  createSubmitGuard,
  flockFormFrom,
  flockSubmission,
  flockTypeChoices,
  type FlockFormState,
} from "../../../lib/screens/flock-forms";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { ARIA_DISABLED, PrimaryButton } from "../ui/Buttons";
import { Chip } from "../ui/Chip";
import { ConfirmDialog, HsDialog } from "../ui/HsDialog";
import { FIELD_HINT, FieldError, FIELD_LABEL, TEXT_INPUT } from "./fields";
import { PhotoField, usePhotoUpload } from "./PhotoField";

export type EditableFlock = {
  id: string;
  name: string;
  description: string | null;
  type: string | null;
  imageUrl: string | null;
};

const MESSAGES = {
  name: "Enter the flock's name.",
  long: "Keep each field under 255 characters.",
  zip: "Enter a 5-digit ZIP code, or leave it empty.",
} as const;

type FieldKey = keyof typeof MESSAGES;

/** Visible busy state for a button kept focusable (`aria-disabled`, not `disabled`, while busy). */

export function EditFlockDialog({
  open,
  onOpenChange,
  flock,
  userId,
  returnFocusTo,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  flock: EditableFlock;
  userId: string;
  returnFocusTo?: () => HTMLElement | null | undefined;
}) {
  const [locked, setLocked] = useState(false);
  return (
    <HsDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Edit flock"
      closeDisabled={locked}
      returnFocusTo={returnFocusTo}
    >
      {/* Content unmounts on close, so every opening starts from the stored flock. */}
      <EditFlockBody flock={flock} userId={userId} onLockChange={setLocked} onClose={() => onOpenChange(false)} />
    </HsDialog>
  );
}

function EditFlockBody({
  flock,
  userId,
  onLockChange,
  onClose,
}: {
  flock: EditableFlock;
  userId: string;
  onLockChange(locked: boolean): void;
  onClose(): void;
}) {
  const id = useId();
  const router = useRouter();
  const utils = trpc.useUtils();
  const photo = usePhotoUpload();
  const [guard] = useState(createSubmitGuard);

  const [form, setForm] = useState<FlockFormState>(() => flockFormFrom(flock));
  // The stored ZIP arrives with its own query; it fills the field once, unless the user has typed there first.
  const location = trpc.flocks.getFlockLocation.useQuery({ flockId: flock.id });
  const zipTouched = useRef(false);
  const storedZip = location.data?.zip;
  const zipLoading = () => storedZip === undefined && !location.isError && !zipTouched.current;
  const omitZip = () => storedZip === undefined && location.isError && !zipTouched.current;
  useEffect(() => {
    if (storedZip === undefined || zipTouched.current) return;
    zipTouched.current = true;
    setForm((f) => ({ ...f, zip: storedZip }));
  }, [storedZip]);
  // The latest values, for a save that waited for an upload while the user kept typing.
  const formRef = useRef(form);
  formRef.current = form;
  const [fieldError, setFieldError] = useState<FieldKey | null>(null);
  const [failure, setFailure] = useState<"save" | "delete" | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);

  const busy = saving || deleting;
  useEffect(() => onLockChange(busy || photo.uploading), [busy, photo.uploading, onLockChange]);
  useEffect(() => () => onLockChange(false), [onLockChange]);

  const update = (patch: Partial<FlockFormState>) => {
    setForm((f) => ({ ...f, ...patch }));
    setFieldError(null);
    setFailure(null);
  };

  const focusError = (error: FieldKey, s: FlockFormState) => {
    const descriptionLong = s.description.trim().length > 255 && s.name.trim().length <= 255;
    const target = error === "zip" ? zipRef : error === "long" && descriptionLong ? descriptionRef : nameRef;
    target.current?.focus();
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    // Saving while the stored ZIP is still loading would clear it; if its lookup failed, the save leaves it alone.
    if (guard.busy() || zipLoading()) return;
    // Validate before waiting for an upload, so a mistake shows at once.
    const first = flockSubmission(form, flock, photo.uploadedRef.current, omitZip());
    if (!first.ok) {
      setFieldError(first.error);
      focusError(first.error, form);
      return;
    }
    await guard.run(async () => {
      setFieldError(null);
      setFailure(null);
      setSaving(true);
      if (!(await photo.ready())) {
        // The picked photo didn't upload: send nothing; the photo field says why and offers a retry or a keep.
        setSaving(false);
        return;
      }
      const latest = formRef.current;
      const result = flockSubmission(latest, flock, photo.uploadedRef.current, omitZip());
      if (!result.ok) {
        setSaving(false);
        setFieldError(result.error);
        focusError(result.error, latest);
        return;
      }
      try {
        await updateFlock(result.input);
      } catch {
        setFailure("save");
        setSaving(false);
        return;
      }
      void refreshAfterFlockChange(utils, flock.id);
      router.refresh();
      toast.success("Flock saved");
      setSaving(false);
      onClose();
    });
  }

  async function confirmDelete() {
    await guard.run(async () => {
      setFailure(null);
      setDeleting(true);
      try {
        await deleteFlock({ flockId: flock.id });
      } catch {
        setFailure("delete");
        setDeleting(false);
        setConfirmOpen(false);
        return;
      }
      void utils.flocks.getFlocks.invalidate();
      router.replace("/app");
      toast.success("Flock deleted");
      setDeleting(false);
      setConfirmOpen(false);
      onClose();
    });
  }

  const nameId = `${id}-name`;
  const descriptionId = `${id}-description`;
  const zipId = `${id}-zip`;
  const zipHintId = `${id}-zip-hint`;
  const typeLabelId = `${id}-type`;
  const errorId = `${id}-error`;
  const nameInvalid = fieldError === "name" || (fieldError === "long" && form.name.trim().length > 255);
  const descriptionInvalid = fieldError === "long" && form.description.trim().length > 255;
  const invalid = (on: boolean) => (on ? ({ "aria-invalid": true, "aria-describedby": errorId } as const) : {});
  const zipInvalid = fieldError === "zip";
  const zipUnknown = /^\d{5}$/.test(form.zip.trim()) && latitudeForZip(form.zip.trim()) === null;
  const saveBlocked = busy || photo.uploading || zipLoading();

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="flex min-w-0 flex-col gap-3.5">
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={nameId} className={FIELD_LABEL}>
          Name
        </label>
        <input
          ref={nameRef}
          id={nameId}
          autoComplete="off"
          value={form.name}
          onChange={(e) => update({ name: e.target.value })}
          {...invalid(nameInvalid)}
          className={TEXT_INPUT}
        />
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={descriptionId} className={FIELD_LABEL}>
          Description
        </label>
        <input
          ref={descriptionRef}
          id={descriptionId}
          autoComplete="off"
          value={form.description}
          onChange={(e) => update({ description: e.target.value })}
          {...invalid(descriptionInvalid)}
          className={TEXT_INPUT}
        />
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={zipId} className={FIELD_LABEL}>
          ZIP code
        </label>
        <input
          ref={zipRef}
          id={zipId}
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={10}
          value={form.zip}
          onChange={(e) => {
            zipTouched.current = true;
            update({ zip: e.target.value });
          }}
          {...(zipInvalid
            ? ({ "aria-invalid": true, "aria-describedby": errorId } as const)
            : zipUnknown
              ? ({ "aria-describedby": zipHintId } as const)
              : {})}
          className={TEXT_INPUT}
        />
        {zipUnknown ? (
          <p id={zipHintId} className={FIELD_HINT}>
            We couldn&apos;t place this ZIP code, so the target uses a general US season.
          </p>
        ) : null}
      </div>

      {fieldError ? <FieldError id={errorId}>{MESSAGES[fieldError]}</FieldError> : null}

      <div className="flex min-w-0 flex-col gap-1.5">
        <div id={typeLabelId} className={FIELD_LABEL}>
          Type
        </div>
        <div role="group" aria-labelledby={typeLabelId} className="flex min-w-0 flex-wrap gap-2">
          {flockTypeChoices(flock.type).map((t) => (
            <Chip key={t.value} label={t.label} selected={form.type === t.value} onClick={() => update({ type: t.value })} />
          ))}
        </div>
      </div>

      <PhotoField
        label="Flock photo"
        currentUrl={photo.uploaded ?? flock.imageUrl}
        userId={userId}
        targetId={flock.id}
        onUploaded={photo.onUploaded}
        onBusyChange={photo.onBusyChange}
        disabled={busy}
        chooseRef={photo.chooseRef}
        {...photo.fieldState}
      />

      {failure === "save" ? <FieldError>Couldn&apos;t save the flock. Try again.</FieldError> : null}
      {failure === "delete" ? <FieldError>Couldn&apos;t delete the flock. Try again.</FieldError> : null}

      <PrimaryButton
        type="submit"
        aria-busy={saving || undefined}
        aria-disabled={saveBlocked || undefined}
      >
        {saving ? "Saving…" : "Save flock"}
      </PrimaryButton>

      <button
        type="button"
        aria-disabled={saveBlocked || undefined}
        onClick={() => {
          if (guard.busy() || photo.uploading) return;
          setConfirmOpen(true);
        }}
        className={`min-h-11 self-center rounded-full px-4 text-[0.9375rem] font-semibold text-hs-warm-text ${ARIA_DISABLED} ${FOCUS_RING} ${COLOR_TRANSITION}`}
      >
        Delete flock
      </button>
      <ConfirmDialog
        open={confirmOpen}
        title={`Delete ${flock.name}?`}
        message="Its breeds, logs, expenses and chores leave FlockNerd with it. This can't be undone."
        confirmLabel="Delete flock"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setConfirmOpen(false)}
      />
    </form>
  );
}
