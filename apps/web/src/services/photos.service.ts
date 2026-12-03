import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";
import { imageExtension } from "@flocknerd/shared";
import { db } from "@lib/db";
import { firebaseDownloadUrl, signPhotoUpload } from "@lib/firebase-admin";
import * as breedsRepo from "../data/breeds.repository";
import { assertFlockOwner } from "./flocks.service";

/** How long a signed upload URL stays valid. */
const UPLOAD_TTL_MS = 10 * 60 * 1000;

/** The one message any signing failure shows; the original error is kept only as its cause. */
const unavailable = (cause?: unknown) =>
  new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Photo uploads aren't available right now", cause });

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
): Promise<{ uploadUrl: string; headers: Record<string, string>; downloadUrl: string; expiresAt: string }> => {
  await assertFlockOwner(input.flockId, userId);
  if (input.breedId !== undefined) {
    const breedFlockId = await breedsRepo.getBreedFlockId(db, input.breedId);
    if (breedFlockId !== input.flockId) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
  }
  const ext = imageExtension(input.contentType);
  if (!ext) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "That image type can't be uploaded" });
  }

  const name = input.breedId ?? `draft-${createId()}`;
  const path = `uploads/${userId}/flocks/${input.flockId}/breeds/${name}-${createId()}.${ext}`;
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
    downloadUrl: firebaseDownloadUrl(signed.bucket, path, token),
    expiresAt: expiresAt.toISOString(),
  };
};
