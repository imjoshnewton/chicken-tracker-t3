import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

// u1 owns f1; any other flock is another user's (or missing).
const assertFlockOwner = mock(async (flockId: string, userId: string, _dbOrTx?: unknown) => {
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

// The bucket's objects: path -> stored size and type.
let objects: Record<string, { size: number; contentType: string }> = {};
let storeResult: "ok" | "null" | "throw" = "ok";
let setTokenFails = false;
const stat = mock(async (path: string) => objects[path] ?? null);
// The token each object serves; the store keeps the first one set (it is idempotent) and resolves it.
let storedTokens: Record<string, string> = {};
const setDownloadToken = mock(async (path: string, token: string): Promise<string> => {
  if (setTokenFails) throw new Error("svc@proj.iam.gserviceaccount.com lacks storage.objects.update");
  storedTokens[path] ??= token;
  return storedTokens[path]!;
});
const photoStore = mock(async () => {
  if (storeResult === "throw") throw new Error("Failed to parse private key");
  return storeResult === "null" ? null : { bucket: "b", stat, setDownloadToken };
});

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("./flocks.service", () => ({ assertFlockOwner }));
// The user lock as a recorder: it runs the callback on `fakeTx`; the call numbered `refuseLockCall` (1-based) is
// refused as for a tombstoned account.
const fakeTx = { tx: "fake" };
let refuseLockCall: number | null = null;
let lockCalls = 0;
const withUserWriteLock = mock(async (_db: unknown, _userId: string, fn: (tx: unknown) => Promise<unknown>) => {
  lockCalls += 1;
  if (refuseLockCall === lockCalls) {
    throw new TRPCError({ code: "FORBIDDEN", message: "ACCOUNT_DELETION_PENDING" });
  }
  return fn(fakeTx);
});
mock.module("../data/user-lock", () => ({ withUserWriteLock }));
mock.module("../data/breeds.repository", () => ({ getBreedFlockId }));
mock.module("@lib/firebase-admin", () => ({
  signPhotoUpload,
  photoStore,
  firebaseDownloadUrl: (bucket: string, path: string, token: string) =>
    `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(path)}?alt=media&token=${token}`,
}));

const { confirmBreedPhotoUpload, createBreedPhotoUpload } = await import("./photos.service");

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
    assertFlockOwner.mockClear();
    withUserWriteLock.mockClear();
    refuseLockCall = null;
    lockCalls = 0;
  });

  test("the target check runs on the caller's lock; signing follows it", async () => {
    await createBreedPhotoUpload({ flockId: "f1", breedId: "b1", contentType: "image/jpeg", size: 10 }, "u1", now);
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1", fakeTx]);
    expect(getBreedFlockId.mock.calls[0]?.[0]).toBe(fakeTx);
    expect(signPhotoUpload).toHaveBeenCalledTimes(1);
  });

  test("a tombstoned account is FORBIDDEN and nothing is signed", async () => {
    refuseLockCall = 1;
    const error = await code(createBreedPhotoUpload({ flockId: "f1", contentType: "image/jpeg", size: 10 }, "u1", now));
    expect(error.code).toBe("FORBIDDEN");
    expect(signPhotoUpload).not.toHaveBeenCalled();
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

  test("the result holds exactly the upload URL, headers, object path, download URL and expiry", async () => {
    const result = await createBreedPhotoUpload({ flockId: "f1", contentType: "image/jpeg", size: 10 }, "u1", now);
    expect(Object.keys(result).sort()).toEqual(["downloadUrl", "expiresAt", "headers", "path", "uploadUrl"]);
    expect(result.path).toBe(lastSign().path);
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

describe("confirmBreedPhotoUpload", () => {
  const breedPath = "uploads/u1/flocks/f1/breeds/b1-abc123.jpg";
  const draftPath = "uploads/u1/flocks/f1/breeds/draft-abc-def456.png";

  beforeEach(() => {
    objects = {
      [breedPath]: { size: 2048, contentType: "image/jpeg" },
      [draftPath]: { size: 10, contentType: "image/png" },
    };
    storeResult = "ok";
    setTokenFails = false;
    stat.mockClear();
    setDownloadToken.mockClear();
    storedTokens = {};
    photoStore.mockClear();
    withUserWriteLock.mockClear();
    refuseLockCall = null;
    lockCalls = 0;
  });

  test("the target check and the token update each run under the caller's lock", async () => {
    await confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1");
    expect(withUserWriteLock).toHaveBeenCalledTimes(2);
    expect(withUserWriteLock.mock.calls.map((c) => c[1])).toEqual(["u1", "u1"]);
    expect(setDownloadToken).toHaveBeenCalledTimes(1);
  });

  test("a tombstoned account on the first lock is FORBIDDEN and touches no object", async () => {
    refuseLockCall = 1;
    const error = await code(confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1"));
    expect(error.code).toBe("FORBIDDEN");
    expect(stat).not.toHaveBeenCalled();
    expect(setDownloadToken).not.toHaveBeenCalled();
  });

  test("a tombstone set after the check refuses the second lock: no new token", async () => {
    refuseLockCall = 2;
    const error = await code(confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1"));
    expect(error.code).toBe("FORBIDDEN");
    expect(stat).toHaveBeenCalledTimes(1);
    expect(setDownloadToken).not.toHaveBeenCalled();
  });

  const generic = async (promise: Promise<unknown>) => {
    const error = await code(promise);
    expect(error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(error.message).toBe("Photo uploads aren't available right now");
    expect(setDownloadToken).not.toHaveBeenCalled();
  };

  test("sets a fresh token with setMetadata and returns the Firebase URL for bucket, path and that token", async () => {
    const result = await confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1");
    expect(setDownloadToken).toHaveBeenCalledTimes(1);
    const [path, token] = setDownloadToken.mock.calls[0]!;
    expect(path).toBe(breedPath);
    expect(token).toMatch(/^[0-9a-f-]{36}$/);
    expect(result).toEqual({
      downloadUrl: `https://firebasestorage.googleapis.com/v0/b/b/o/${encodeURIComponent(breedPath)}?alt=media&token=${token}`,
    });
  });

  test("each confirm offers its own token, and the URL carries the token the store says is in effect", async () => {
    const first = await confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1");
    const second = await confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1");
    expect(setDownloadToken.mock.calls[0]![1]).not.toBe(setDownloadToken.mock.calls[1]![1]);
    expect(second.downloadUrl).toBe(first.downloadUrl);
    expect(second.downloadUrl).toEndWith(`token=${storedTokens[breedPath]}`);
  });

  test("a timed-out request landing after its successful retry leaves the retry's URL valid", async () => {
    // A's token write stalls past the timeout; B (the retry) completes; then A's write lands.
    let landA!: () => void;
    setDownloadToken.mockImplementationOnce(
      (path: string, token: string) =>
        new Promise<string>((resolve) => {
          landA = () => {
            storedTokens[path] ??= token;
            resolve(storedTokens[path]!);
          };
        }),
    );
    const a = await code(
      confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1", { storageTimeoutMs: 20 }),
    );
    expect(a.code).toBe("INTERNAL_SERVER_ERROR");
    const b = await confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1");
    landA();
    await Bun.sleep(0);
    expect(b.downloadUrl).toEndWith(`token=${storedTokens[breedPath]}`);
  });

  test("a draft upload for a breed not saved yet is confirmed", async () => {
    const result = await confirmBreedPhotoUpload({ flockId: "f1", path: draftPath }, "u1");
    expect(result.downloadUrl).toContain(encodeURIComponent(draftPath));
  });

  test("another user's flock, or a breed of another flock, is NOT_FOUND and touches no object", async () => {
    const otherFlock = "uploads/u1/flocks/f2/breeds/b2-abc.jpg";
    objects[otherFlock] = { size: 10, contentType: "image/jpeg" };
    expect((await code(confirmBreedPhotoUpload({ flockId: "f2", path: otherFlock }, "u1"))).code).toBe("NOT_FOUND");
    expect((await code(confirmBreedPhotoUpload({ flockId: "f1", breedId: "b2", path: breedPath }, "u1"))).code).toBe(
      "NOT_FOUND",
    );
    expect(stat).not.toHaveBeenCalled();
    expect(setDownloadToken).not.toHaveBeenCalled();
  });

  test("a path outside the caller's flock and breed prefix is NOT_FOUND and touches no object", async () => {
    const outside = [
      "uploads/u2/flocks/f1/breeds/b1-abc.jpg",
      "uploads/u1/flocks/f2/breeds/b1-abc.jpg",
      "uploads/u1/flocks/f1/breeds/b2-abc.jpg",
      "uploads/u1/flocks/f1/breeds/draft-abc-def.jpg",
      "uploads/u1/flocks/f1/breeds/b1-../../../../u2/flocks/f9/breeds/b9-x.jpg",
      "uploads/u1/flocks/f1/breeds/b1-abc/../../x.jpg",
      "uploads/u1/flocks/f1/breeds/b1-abc.jpg/x",
      "uploads/u1/flocks/f1/breeds/b1-abc.exe",
      "uploads/u1/flocks/f1/breeds/b1-.jpg",
      "other/uploads/u1/flocks/f1/breeds/b1-abc.jpg",
    ];
    for (const path of outside) {
      objects[path] = { size: 10, contentType: "image/jpeg" };
      const error = await code(confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path }, "u1"));
      expect(error.code).toBe("NOT_FOUND");
    }
    // A breed's path isn't a draft path either.
    expect((await code(confirmBreedPhotoUpload({ flockId: "f1", path: breedPath }, "u1"))).code).toBe("NOT_FOUND");
    expect(stat).not.toHaveBeenCalled();
    expect(setDownloadToken).not.toHaveBeenCalled();
  });

  test("a missing object is the generic error", async () => {
    await generic(confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: "uploads/u1/flocks/f1/breeds/b1-gone.jpg" }, "u1"));
  });

  test("an object over the size limit, empty or of unknown size is the generic error", async () => {
    for (const size of [5242881, 0, Number.NaN]) {
      objects[breedPath] = { size, contentType: "image/jpeg" };
      await generic(confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1"));
    }
    objects[breedPath] = { size: 5242880, contentType: "image/jpeg" };
    await confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1");
    expect(setDownloadToken).toHaveBeenCalledTimes(1);
  });

  test("an object of a type that isn't uploadable, or that doesn't match its extension, is the generic error", async () => {
    for (const contentType of ["image/heic", "text/html", "", "image/png"]) {
      objects[breedPath] = { size: 10, contentType };
      await generic(confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1"));
    }
  });

  test("a hung token update times out: the generic error, the lock is let go, and a retry succeeds", async () => {
    setDownloadToken.mockImplementationOnce(() => new Promise<never>(() => {}));
    const started = Date.now();
    const error = await code(
      confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1", { storageTimeoutMs: 20 }),
    );
    expect(Date.now() - started).toBeLessThan(1000);
    expect(error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(error.message).toBe("Photo uploads aren't available right now");
    expect((error.cause as Error).message).toMatch(/timed out/);
    // The second lock's callback rejected, so its transaction rolled back and the lock was released.
    expect(withUserWriteLock).toHaveBeenCalledTimes(2);
    const retry = await confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1");
    expect(retry.downloadUrl).toContain("token=");
  });

  test("the token update is bounded at 10 seconds by default", async () => {
    const { STORAGE_TIMEOUT_MS } = await import("./photos.service");
    expect(STORAGE_TIMEOUT_MS).toBe(10_000);
  });

  test("an unconfigured or failing store is the generic error, keeping the original only as its cause", async () => {
    storeResult = "null";
    await generic(confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1"));
    storeResult = "throw";
    await generic(confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1"));
    storeResult = "ok";
    setTokenFails = true;
    const error = await code(confirmBreedPhotoUpload({ flockId: "f1", breedId: "b1", path: breedPath }, "u1"));
    expect(error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(error.message).toBe("Photo uploads aren't available right now");
    expect((error.cause as Error).message).toContain("storage.objects.update");
  });
});
