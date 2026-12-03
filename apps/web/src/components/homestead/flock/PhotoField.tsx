"use client";

import { displayableImage } from "@flocknerd/shared";
import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { LuImage } from "react-icons/lu";
import { uploadImage } from "../../../lib/firebase-upload";
import { IMAGE_ACCEPT, imageFileError, imageUploadPath } from "../../../lib/screens/flock-forms";
import { OutlineButton } from "../ui/Buttons";
import { FIELD_LABEL, FieldError } from "./fields";

const ERRORS = {
  type: "Use a PNG, JPEG, GIF or WebP image.",
  size: "Keep the photo under 5 MB.",
  upload: "Couldn't upload the photo. Try again.",
} as const;

/**
 * A photo picker: the current photo (or a placeholder), a "Choose photo" button over a visually hidden file input,
 * and the upload's progress and errors. Uploads to `uploads/{userId}/{targetId}.{ext}` as soon as a file is picked;
 * `onUploaded` gets the download URL before `onBusyChange(false)`.
 */
export function PhotoField({
  label,
  currentUrl,
  userId,
  targetId,
  onUploaded,
  onBusyChange,
}: {
  label: string;
  /** The uploaded photo, else the stored one. */
  currentUrl: string | null;
  userId: string;
  targetId: string;
  onUploaded(url: string): void;
  onBusyChange(busy: boolean): void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const mounted = useRef(true);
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
      if (mounted.current) setError("upload");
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
            aria-busy={busy || undefined}
            aria-disabled={busy || undefined}
            aria-describedby={error ? errorId : undefined}
            onClick={() => {
              if (busyRef.current) return;
              inputRef.current?.click();
            }}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
          >
            Choose photo
          </OutlineButton>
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
      {error ? <FieldError id={errorId}>{ERRORS[error]}</FieldError> : null}
    </div>
  );
}

/**
 * The dialog side of a `PhotoField`: the uploaded URL (kept across failed saves), whether an upload runs, and
 * `settled()`, which resolves once no upload is running, so Save can wait for one.
 */
export function usePhotoUpload() {
  const [uploaded, setUploaded] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const uploadedRef = useRef<string | null>(null);
  const waiter = useRef<{ promise: Promise<void>; resolve(): void } | null>(null);

  const onUploaded = useCallback((url: string) => {
    uploadedRef.current = url;
    setUploaded(url);
  }, []);

  const onBusyChange = useCallback((busy: boolean) => {
    setUploading(busy);
    if (busy) {
      if (!waiter.current) {
        let resolve!: () => void;
        const promise = new Promise<void>((r) => {
          resolve = r;
        });
        waiter.current = { promise, resolve };
      }
    } else {
      waiter.current?.resolve();
      waiter.current = null;
    }
  }, []);

  const settled = useCallback(() => waiter.current?.promise ?? Promise.resolve(), []);

  return { uploaded, uploadedRef, uploading, onUploaded, onBusyChange, settled };
}
