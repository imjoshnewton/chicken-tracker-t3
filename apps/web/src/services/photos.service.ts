import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";
import { IMAGE_EXTENSIONS, IMAGE_MAX_BYTES, imageExtension } from "@flocknerd/shared";
import { db } from "@lib/db";
import { firebaseDownloadUrl, photoStore, signPhotoUpload, type StoredPhoto } from "@lib/firebase-admin";
import type { DBOrTx } from "@lib/db/types";
import * as breedsRepo from "../data/breeds.repository";
import { withUserWriteLock } from "../data/user-lock";
import { assertFlockOwner } from "./flocks.service";

/** How long a signed upload URL stays valid. */
const UPLOAD_TTL_MS = 10 * 60 * 1000;

/**
 * How long the token update may take. It runs inside the caller's write-lock transaction, so a stalled
 * storage request must not pin the lock and a pooled connection; a timeout is an ordinary (retryable) failure.
 */
export const STORAGE_TIMEOUT_MS = 10_000;

/** A storage call took longer than its timeout. The request itself may still complete. */
class StorageTimeoutError extends Error {
  constructor(operation: string) {
    super(`Storage ${operation} timed out`);
    this.name = "StorageTimeoutError";
  }
}

function withTimeout<T>(operation: string, ms: number, run: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new StorageTimeoutError(operation)), ms);
  });
  return Promise.race([run(), timeout]).finally(() => clearTimeout(timer));
}

/** The one message any signing failure shows; the original error is kept only as its cause. */
const unavailable = (cause?: unknown) =>
  new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Photo uploads aren't available right now", cause });

/**
 * Checks the flock is the caller's and, when given, that the breed is in it (NOT_FOUND otherwise), under the
 * caller's write lock (FORBIDDEN once the account is being deleted).
 */
const assertPhotoTarget = (flockId: string, breedId: string | undefined, userId: string) =>
  withUserWriteLock(db, userId, (tx) => checkPhotoTarget(tx, flockId, breedId, userId));

const checkPhotoTarget = async (tx: DBOrTx, flockId: string, breedId: string | undefined, userId: string) => {
  await assertFlockOwner(flockId, userId, tx);
  if (breedId !== undefined) {
    const breedFlockId = await breedsRepo.getBreedFlockId(tx, breedId);
    if (breedFlockId !== flockId) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
  }
};

/** Where uploads for this caller, flock and breed (or a draft) are named; the leaf adds a random id and extension. */
const photoPrefix = (userId: string, flockId: string, breedId: string | undefined) =>
  `uploads/${userId}/flocks/${flockId}/breeds/${breedId ?? "draft"}-`;

/** The rest of a path after its prefix: a breed's single random id, or a draft's two, and an image extension. */
const BREED_LEAF = /^[a-z0-9]+\.([a-z]+)$/;
const DRAFT_LEAF = /^[a-z0-9]+-[a-z0-9]+\.([a-z]+)$/;

/**
 * A short-lived signed PUT for one breed photo in the caller's own flock. The object path is
 * scoped to the caller, flock and breed (or a draft id for a breed not saved yet); the signature
 * fixes the content type, the download token and the declared size (already capped at
 * IMAGE_MAX_BYTES by the router).
 */
export const createBreedPhotoUpload = async (
  input: { flockId: string; breedId?: string; contentType: string; size: number },
  userId: string,
  now = new Date(),
): Promise<{
  uploadUrl: string;
  headers: Record<string, string>;
  path: string;
  downloadUrl: string;
  expiresAt: string;
}> => {
  await assertPhotoTarget(input.flockId, input.breedId, userId);
  const ext = imageExtension(input.contentType);
  if (!ext) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "That image type can't be uploaded" });
  }

  const leaf = input.breedId === undefined ? `${createId()}-${createId()}` : createId();
  const path = `${photoPrefix(userId, input.flockId, input.breedId)}${leaf}.${ext}`;
  const token = crypto.randomUUID();
  const expiresAt = new Date(now.getTime() + UPLOAD_TTL_MS);

  let signed: Awaited<ReturnType<typeof signPhotoUpload>>;
  try {
    signed = await signPhotoUpload({ path, contentType: input.contentType, size: input.size, token, expiresAt });
  } catch (error) {
    // Admin init, key parsing and GCS/IAM errors can name the service account; never pass them on.
    throw unavailable(error);
  }
  if (!signed) {
    throw unavailable();
  }

  return {
    uploadUrl: signed.url,
    headers: signed.headers,
    path,
    downloadUrl: firebaseDownloadUrl(signed.bucket, path, token),
    expiresAt: expiresAt.toISOString(),
  };
};

/** Whether a stored object is an image the upload could have made: 1 byte to the limit, of its path's type. */
const isUploadedImage = (stored: StoredPhoto, ext: string) =>
  Number.isInteger(stored.size) &&
  stored.size >= 1 &&
  stored.size <= IMAGE_MAX_BYTES &&
  imageExtension(stored.contentType) === ext;

/**
 * Finishes an upload made through `createBreedPhotoUpload`: re-checks the flock and breed (under the caller's lock), accepts only a path
 * inside the caller's own prefix for them, checks the object is there within the limits, then sets a fresh
 * download token on it through the Admin SDK (bounded by `STORAGE_TIMEOUT_MS`; idempotent, see
 * `PhotoStore.setDownloadToken`) and returns the URL the token in effect serves. The token set by the upload's header is not relied on.
 */
export const confirmBreedPhotoUpload = async (
  input: { flockId: string; breedId?: string; path: string },
  userId: string,
  opts: { storageTimeoutMs?: number } = {},
): Promise<{ downloadUrl: string }> => {
  await assertPhotoTarget(input.flockId, input.breedId, userId);
  const prefix = photoPrefix(userId, input.flockId, input.breedId);
  const leaf = input.path.startsWith(prefix) ? input.path.slice(prefix.length) : null;
  const ext = leaf === null ? null : (input.breedId === undefined ? DRAFT_LEAF : BREED_LEAF).exec(leaf)?.[1];
  if (!ext || !Object.values(IMAGE_EXTENSIONS).includes(ext)) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  let store: Awaited<ReturnType<typeof photoStore>>;
  let stored: StoredPhoto | null;
  try {
    store = await photoStore();
    stored = store ? await store.stat(input.path) : null;
  } catch (error) {
    throw unavailable(error);
  }
  if (!store || !stored || !isUploadedImage(stored, ext)) {
    throw unavailable();
  }

  const offered = crypto.randomUUID();
  const photoStoreHandle = store;
  // Under the lock again, so a deletion requested since the check refuses the new token. The store keeps a token
  // already on the object, and a timed-out earlier attempt landing late can't replace this one's, so the URL
  // returned here keeps working.
  const token = await withUserWriteLock(db, userId, async () => {
    try {
      return await withTimeout("setDownloadToken", opts.storageTimeoutMs ?? STORAGE_TIMEOUT_MS, () =>
        photoStoreHandle.setDownloadToken(input.path, offered),
      );
    } catch (error) {
      throw unavailable(error);
    }
  });
  return { downloadUrl: firebaseDownloadUrl(store.bucket, input.path, token) };
};
