"use client";

import { displayableImage } from "@flocknerd/shared";
import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type Ref } from "react";
import { LuImage } from "react-icons/lu";
import { uploadImage } from "../../../lib/firebase-upload";
import {
  createUploadTracker,
  IMAGE_ACCEPT,
  imageFileError,
  imageUploadPath,
  photoGate,
} from "../../../lib/screens/flock-forms";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { ARIA_DISABLED, OutlineButton } from "../ui/Buttons";
import { FIELD_LABEL, FieldError } from "./fields";

const ERRORS = {
  type: "Use a PNG, JPEG, GIF or WebP image.",
  size: "Keep the photo under 5 MB.",
} as const;
const UPLOAD_FAILED = "Couldn't upload the photo. Try again.";
const SAVE_REFUSED = "The photo didn't upload. Try again, or keep the current photo.";

/**
 * A photo picker: the current photo (or a placeholder), a "Choose photo" button over a visually hidden file input,
 * and the upload's progress and errors. Uploads to `uploads/{userId}/{targetId}.{ext}` as soon as a file is picked;
 * `onUploaded` gets the download URL before `onBusyChange(false)`. While the last upload `failed`, "Keep current photo"
 * (`onDiscard`) drops the failed pick; `refused` says a Save was turned away by that failure.
 */
export function PhotoField({
  label,
  currentUrl,
  userId,
  targetId,
  onUploaded,
  onBusyChange,
  disabled = false,
  chooseRef,
  failed = false,
  refused = false,
  onDiscard,
}: {
  label: string;
  /** The uploaded photo, else the stored one. */
  currentUrl: string | null;
  userId: string;
  targetId: string;
  onUploaded(url: string): void;
  onBusyChange(busy: boolean): void;
  /** A save or delete is in flight: "Choose photo" stays focusable but does nothing. */
  disabled?: boolean;
  chooseRef?: Ref<HTMLButtonElement>;
  /** The last upload failed and hasn't been retried or discarded. */
  failed?: boolean;
  /** A Save was refused because of that failure. */
  refused?: boolean;
  onDiscard?(): void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const mounted = useRef(true);
  const chooseOwnRef = useRef<HTMLButtonElement | null>(null);
  const [error, setError] = useState<keyof typeof ERRORS | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Cleared so picking the same file again (after a failure) still fires a change.
    e.target.value = "";
    if (!file || busyRef.current) return;
    const invalid = imageFileError(file);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    busyRef.current = true;
    setProgress(0);
    onBusyChange(true);
    try {
      const url = await uploadImage(file, imageUploadPath(userId, targetId, file), (ratio) => {
        if (mounted.current) setProgress(Math.round(ratio * 100));
      });
      onUploaded(url);
    } catch {
      // The dialog's hook learns of the failure (no URL arrived) and passes it back as `failed`.
    } finally {
      busyRef.current = false;
      if (mounted.current) setProgress(null);
      onBusyChange(false);
    }
  }

  const labelId = `${id}-label`;
  const errorId = `${id}-error`;
  const shown = displayableImage(currentUrl);
  const busy = progress !== null;
  const message = error ? ERRORS[error] : failed ? (refused ? SAVE_REFUSED : UPLOAD_FAILED) : null;
  const setChooseRef = (el: HTMLButtonElement | null) => {
    chooseOwnRef.current = el;
    if (typeof chooseRef === "function") chooseRef(el);
    else if (chooseRef) (chooseRef as { current: HTMLButtonElement | null }).current = el;
  };

  return (
    <div role="group" aria-labelledby={labelId} className="flex min-w-0 flex-col gap-1.5">
      <div id={labelId} className={FIELD_LABEL}>
        {label}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3.5">
        {shown ? (
          <Image
            src={shown}
            alt={label}
            width={96}
            height={96}
            unoptimized
            className="size-24 shrink-0 rounded-2xl object-cover"
          />
        ) : (
          <div className="flex size-24 shrink-0 items-center justify-center rounded-2xl bg-hs-surface-muted text-hs-text-accent">
            <LuImage aria-hidden="true" size={28} />
            <span className="sr-only">No photo yet.</span>
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <OutlineButton
            ref={setChooseRef}
            aria-busy={busy || undefined}
            aria-disabled={busy || disabled || undefined}
            aria-describedby={message ? errorId : undefined}
            onClick={() => {
              if (busyRef.current || disabled) return;
              inputRef.current?.click();
            }}
          >
            Choose photo
          </OutlineButton>
          {failed && onDiscard ? (
            <button
              type="button"
              aria-disabled={disabled || undefined}
              aria-describedby={errorId}
              onClick={() => {
                if (disabled) return;
                setError(null);
                onDiscard();
                chooseOwnRef.current?.focus();
              }}
              className={`min-h-11 self-start rounded-full px-1 text-sm font-semibold text-hs-primary underline-offset-2 hover:underline ${ARIA_DISABLED} ${FOCUS_RING} ${COLOR_TRANSITION}`}
            >
              Keep current photo
            </button>
          ) : null}
          <p aria-live="polite" className="min-w-0 text-[0.8125rem] tabular-nums text-hs-text-muted">
            {busy ? `Uploading… ${progress}%` : ""}
          </p>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(e) => void pick(e)}
      />
      {message ? <FieldError id={errorId}>{message}</FieldError> : null}
    </div>
  );
}

/**
 * The dialog side of a `PhotoField`: the uploaded URL (kept across failed saves), whether an upload runs, and
 * `ready()`, which waits for a running upload and says whether Save may send. A failed upload keeps refusing Save
 * (showing why under the photo and focusing "Choose photo") until a new upload succeeds or the user keeps the
 * current photo. Spread `fieldState` onto the `PhotoField`.
 */
export function usePhotoUpload() {
  const [uploaded, setUploaded] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const uploadedRef = useRef<string | null>(null);
  const [tracker] = useState(createUploadTracker);
  const [failed, setFailed] = useState(false);
  const [refused, setRefused] = useState(false);
  const okRef = useRef(false);
  /** The "Choose photo" button: focused after a failed upload Save waited for (its error is linked to it). */
  const chooseRef = useRef<HTMLButtonElement>(null);

  const onUploaded = useCallback(
    (url: string) => {
      uploadedRef.current = url;
      setUploaded(url);
      okRef.current = true;
      tracker.uploaded();
    },
    [tracker],
  );

  const onBusyChange = useCallback(
    (busy: boolean) => {
      setUploading(busy);
      setRefused(false);
      if (busy) {
        okRef.current = false;
        setFailed(false);
        tracker.start();
      } else {
        setFailed(!okRef.current);
        tracker.end();
      }
    },
    [tracker],
  );

  const onDiscard = useCallback(() => {
    tracker.discard();
    setFailed(false);
    setRefused(false);
  }, [tracker]);

  const ready = useCallback(
    () =>
      photoGate(tracker.settled, () => {
        setFailed(true);
        setRefused(true);
        chooseRef.current?.focus();
      }),
    [tracker],
  );

  return {
    uploaded,
    uploadedRef,
    uploading,
    onUploaded,
    onBusyChange,
    ready,
    chooseRef,
    fieldState: { failed, refused, onDiscard },
  };
}
