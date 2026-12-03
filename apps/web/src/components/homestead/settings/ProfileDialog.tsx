"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { updateUser } from "../../../actions/users.actions";
import { createSubmitGuard } from "../../../lib/screens/flock-forms";
import { profileSubmission, type ProfileFormState } from "../../../lib/screens/settings-actions";
import { FieldError, FIELD_LABEL, TEXT_INPUT } from "../flock/fields";
import { PhotoField, usePhotoUpload } from "../flock/PhotoField";
import { PrimaryButton } from "../ui/Buttons";
import { HsDialog } from "../ui/HsDialog";
import type { SettingsProfile } from "./ProfileCard";

const MESSAGES = {
  name: "Enter your name.",
  long: "Keep your name under 255 characters.",
} as const;

const ARIA_DISABLED = "aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

/** Edit profile: name and photo, saved through `updateUser`. */
export function ProfileDialog({
  open,
  onOpenChange,
  profile,
  userId,
  returnFocusTo,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  profile: SettingsProfile;
  userId: string;
  returnFocusTo?: () => HTMLElement | null | undefined;
}) {
  const [locked, setLocked] = useState(false);
  return (
    <HsDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Edit profile"
      closeDisabled={locked}
      returnFocusTo={returnFocusTo}
    >
      {/* Content unmounts on close, so every opening starts from the saved profile. */}
      <ProfileBody profile={profile} userId={userId} onLockChange={setLocked} onClose={() => onOpenChange(false)} />
    </HsDialog>
  );
}

function ProfileBody({
  profile,
  userId,
  onLockChange,
  onClose,
}: {
  profile: SettingsProfile;
  userId: string;
  onLockChange(locked: boolean): void;
  onClose(): void;
}) {
  const id = useId();
  const router = useRouter();
  const photo = usePhotoUpload();
  const [guard] = useState(createSubmitGuard);

  const [form, setForm] = useState<ProfileFormState>(() => ({ name: profile.name }));
  // The latest values, for a save that waited for an upload while the user kept typing.
  const formRef = useRef(form);
  formRef.current = form;
  const [fieldError, setFieldError] = useState<keyof typeof MESSAGES | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => onLockChange(saving || photo.uploading), [saving, photo.uploading, onLockChange]);
  useEffect(() => () => onLockChange(false), [onLockChange]);

  // A new upload wins; otherwise the stored photo is sent back unchanged.
  const image = () => photo.uploadedRef.current ?? profile.image;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (guard.busy()) return;
    const first = profileSubmission(form, image());
    if (!first.ok) {
      setFieldError(first.error);
      nameRef.current?.focus();
      return;
    }
    await guard.run(async () => {
      setFieldError(null);
      setFailed(false);
      setSaving(true);
      if ((await photo.settled()) === "failed") {
        // The picked photo didn't upload: send nothing; its error stays shown under the photo.
        setSaving(false);
        photo.chooseRef.current?.focus();
        return;
      }
      const result = profileSubmission(formRef.current, image());
      if (!result.ok) {
        setSaving(false);
        setFieldError(result.error);
        nameRef.current?.focus();
        return;
      }
      try {
        await updateUser(result.input);
      } catch {
        // Name and uploaded photo stay; the dialog stays open for a retry.
        setFailed(true);
        setSaving(false);
        return;
      }
      // Re-renders the shell layout, so the top bar avatar follows the new name and photo.
      router.refresh();
      toast.success("Profile saved");
      setSaving(false);
      onClose();
    });
  }

  const nameId = `${id}-name`;
  const errorId = `${id}-error`;

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="flex min-w-0 flex-col gap-3.5">
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={nameId} className={FIELD_LABEL}>
          Name
        </label>
        <input
          ref={nameRef}
          id={nameId}
          autoComplete="name"
          value={form.name}
          onChange={(e) => {
            setForm({ name: e.target.value });
            setFieldError(null);
            setFailed(false);
          }}
          {...(fieldError ? ({ "aria-invalid": true, "aria-describedby": errorId } as const) : {})}
          className={TEXT_INPUT}
        />
      </div>
      {fieldError ? <FieldError id={errorId}>{MESSAGES[fieldError]}</FieldError> : null}

      <PhotoField
        label="Profile photo"
        currentUrl={photo.uploaded ?? profile.image}
        userId={userId}
        targetId={userId}
        onUploaded={photo.onUploaded}
        onBusyChange={photo.onBusyChange}
        disabled={saving}
        chooseRef={photo.chooseRef}
      />

      {failed ? <FieldError>Couldn&apos;t save your profile. Try again.</FieldError> : null}

      <PrimaryButton
        type="submit"
        aria-busy={saving || undefined}
        // Not while uploading: Save waits for the upload, then sends.
        aria-disabled={saving || undefined}
        className={ARIA_DISABLED}
      >
        {saving ? "Saving…" : "Save profile"}
      </PrimaryButton>
    </form>
  );
}
