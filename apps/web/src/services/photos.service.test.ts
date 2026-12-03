import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

// u1 owns f1; any other flock is another user's (or missing).
const assertFlockOwner = mock(async (flockId: string, userId: string) => {
  if (userId !== "u1" || flockId !== "f1") throw new TRPCError({ code: "NOT_FOUND" });
});
// Stored flock of each breed.
const breedFlocks: Record<string, string> = { b1: "f1", b2: "f2" };
const getBreedFlockId = mock(async (_db: unknown, breedId: string) => breedFlocks[breedId] ?? null);

type SignParams = { path: string; contentType: string; size: number; token: string; expiresAt: Date };
let signerResult: "ok" | "null" | "throw" = "ok";
const signPhotoUpload = mock(async (p: SignParams) => {
  if (signerResult === "throw") {
    throw new Error("Failed to parse private key; FIREBASE svc@proj.iam.gserviceaccount.com lacks storage.objects.create");
  }
  return signerResult === "null"
    ? null
    : {
        url: "https://signed",
        headers: {
          "x-goog-meta-firebaseStorageDownloadTokens": p.token,
          "x-goog-content-length-range": `1,${p.size}`,
          "Content-Type": p.contentType,
        },
        bucket: "b",
      };
});

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("./flocks.service", () => ({ assertFlockOwner }));
mock.module("../data/breeds.repository", () => ({ getBreedFlockId }));
mock.module("@lib/firebase-admin", () => ({
  signPhotoUpload,
  firebaseDownloadUrl: (bucket: string, path: string, token: string) =>
    `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(path)}?alt=media&token=${token}`,
}));

const { createBreedPhotoUpload } = await import("./photos.service");

async function code(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  return error as TRPCError;
}

const lastSign = () => signPhotoUpload.mock.calls.at(-1)![0];

describe("createBreedPhotoUpload", () => {
  const now = new Date(Date.UTC(2026, 11, 3, 12, 0, 0));

  beforeEach(() => {
    signerResult = "ok";
    signPhotoUpload.mockClear();
    getBreedFlockId.mockClear();
  });

  test("another user's flock is NOT_FOUND and nothing is signed", async () => {
    const error = await code(createBreedPhotoUpload({ flockId: "f2", contentType: "image/jpeg", size: 10 }, "u1", now));
    expect(error.code).toBe("NOT_FOUND");
    expect(signPhotoUpload).not.toHaveBeenCalled();
  });

  test("a breed of another flock, or no such breed, is NOT_FOUND", async () => {
    for (const breedId of ["b2", "missing"]) {
      const error = await code(
        createBreedPhotoUpload({ flockId: "f1", breedId, contentType: "image/jpeg", size: 10 }, "u1", now),
      );
      expect(error.code).toBe("NOT_FOUND");
    }
    expect(signPhotoUpload).not.toHaveBeenCalled();
  });

  test("a type that isn't uploadable is BAD_REQUEST", async () => {
    const error = await code(createBreedPhotoUpload({ flockId: "f1", contentType: "image/heic", size: 10 }, "u1", now));
    expect(error.code).toBe("BAD_REQUEST");
    expect(signPhotoUpload).not.toHaveBeenCalled();
  });

  test("the object path is scoped to the caller, flock and breed", async () => {
    await createBreedPhotoUpload({ flockId: "f1", breedId: "b1", contentType: "image/jpeg", size: 10 }, "u1", now);
    expect(lastSign().path).toMatch(/^uploads\/u1\/flocks\/f1\/breeds\/b1-[a-z0-9]+\.jpg$/);

    await createBreedPhotoUpload({ flockId: "f1", contentType: "image/png", size: 10 }, "u1", now);
    const first = lastSign().path;
    expect(first).toMatch(/^uploads\/u1\/flocks\/f1\/breeds\/draft-[a-z0-9]+-[a-z0-9]+\.png$/);

    await createBreedPhotoUpload({ flockId: "f1", contentType: "image/png", size: 10 }, "u1", now);
    expect(lastSign().path).not.toBe(first);
  });

  test("the signer gets the content type, the declared size and a 10 minute expiry", async () => {
    const result = await createBreedPhotoUpload({ flockId: "f1", contentType: "image/webp", size: 204800 }, "u1", now);
    expect(lastSign().contentType).toBe("image/webp");
    expect(lastSign().size).toBe(204800);
    expect(lastSign().expiresAt.getTime()).toBe(now.getTime() + 600_000);
    expect(result.expiresAt).toBe(new Date(now.getTime() + 600_000).toISOString());
  });

  test("the download URL carries the same token as the upload metadata", async () => {
    const result = await createBreedPhotoUpload({ flockId: "f1", contentType: "image/jpeg", size: 10 }, "u1", now);
    const token = result.headers["x-goog-meta-firebaseStorageDownloadTokens"];
    expect(token).toBeTruthy();
    expect(token).toBe(lastSign().token);
    expect(new URL(result.downloadUrl).searchParams.get("token")).toBe(token!);
    expect(result.downloadUrl).toContain(encodeURIComponent(lastSign().path));
    expect(result.uploadUrl).toBe("https://signed");
  });

  test("each upload gets its own token", async () => {
    await createBreedPhotoUpload({ flockId: "f1", contentType: "image/jpeg", size: 10 }, "u1", now);
    const first = lastSign().token;
    await createBreedPhotoUpload({ flockId: "f1", contentType: "image/jpeg", size: 10 }, "u1", now);
    expect(lastSign().token).not.toBe(first);
  });

  test("the result holds exactly the upload URL, headers, download URL and expiry", async () => {
    const result = await createBreedPhotoUpload({ flockId: "f1", contentType: "image/jpeg", size: 10 }, "u1", now);
    expect(Object.keys(result).sort()).toEqual(["downloadUrl", "expiresAt", "headers", "uploadUrl"]);
  });

  test("an unconfigured signer is INTERNAL_SERVER_ERROR without naming the configuration", async () => {
    signerResult = "null";
    const error = await code(createBreedPhotoUpload({ flockId: "f1", contentType: "image/jpeg", size: 10 }, "u1", now));
    expect(error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(error.message).toBe("Photo uploads aren't available right now");
    expect(error.message).not.toContain("FIREBASE");
  });

  test("a signing failure is the same generic error, keeping the original only as its cause", async () => {
    signerResult = "throw";
    const error = await code(createBreedPhotoUpload({ flockId: "f1", contentType: "image/jpeg", size: 10 }, "u1", now));
    expect(error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(error.message).toBe("Photo uploads aren't available right now");
    expect(error.message).not.toContain("FIREBASE");
    expect(error.message).not.toContain("private key");
    expect((error.cause as Error).message).toContain("Failed to parse private key");
  });
});
