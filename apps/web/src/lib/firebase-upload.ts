"use client";

import { getDownloadURL, ref, uploadBytesResumable } from "firebase/storage";
import { storage } from "./firebase";

/**
 * Uploads a photo to Firebase Storage at `path` (the legacy flock and breed forms' bucket layout) and resolves its
 * download URL. `onProgress` gets the transferred share, 0–1. Rejects when the upload or the URL lookup fails.
 */
export async function uploadImage(file: File, path: string, onProgress?: (ratio: number) => void): Promise<string> {
  const target = ref(storage, path);
  const task = uploadBytesResumable(target, file, { contentType: file.type });
  await new Promise<void>((resolve, reject) => {
    task.on(
      "state_changed",
      (snap) => {
        if (snap.totalBytes > 0) onProgress?.(snap.bytesTransferred / snap.totalBytes);
      },
      reject,
      () => resolve(),
    );
  });
  return getDownloadURL(target);
}
