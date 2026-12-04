import { describe, expect, mock, test } from "bun:test";
import {
  PHOTO_BUCKET_DEFAULT,
  createPhotoSigner,
  createPhotoStore,
  firebaseCredentials,
  firebaseDownloadUrl,
  type PhotoBucket,
} from "./firebase-admin";

const full = {
  FIREBASE_PROJECT_ID: "proj",
  FIREBASE_CLIENT_EMAIL: "svc@proj.iam.gserviceaccount.com",
  FIREBASE_PRIVATE_KEY: "-----BEGIN-----\\nabc\\n-----END-----",
};

describe("firebaseCredentials", () => {
  test("nothing configured is null", () => {
    expect(firebaseCredentials({})).toBeNull();
  });

  test("any missing or blank value is null", () => {
    expect(firebaseCredentials({ ...full, FIREBASE_PRIVATE_KEY: "" })).toBeNull();
    expect(firebaseCredentials({ ...full, FIREBASE_PRIVATE_KEY: "   " })).toBeNull();
    expect(firebaseCredentials({ ...full, FIREBASE_PROJECT_ID: undefined })).toBeNull();
    expect(firebaseCredentials({ ...full, FIREBASE_CLIENT_EMAIL: " " })).toBeNull();
  });

  test("escaped newlines in the private key become real ones", () => {
    expect(firebaseCredentials({ ...full, FIREBASE_PRIVATE_KEY: "a\\nb" })?.privateKey).toBe("a\nb");
  });

  test("the bucket defaults to the app's bucket and can be overridden", () => {
    expect(firebaseCredentials(full)).toEqual({
      projectId: "proj",
      clientEmail: "svc@proj.iam.gserviceaccount.com",
      privateKey: "-----BEGIN-----\nabc\n-----END-----",
      bucket: PHOTO_BUCKET_DEFAULT,
    });
    expect(PHOTO_BUCKET_DEFAULT).toBe("chicken-tracker-83ef8.appspot.com");
    expect(firebaseCredentials({ ...full, FIREBASE_STORAGE_BUCKET: "other" })?.bucket).toBe("other");
    expect(firebaseCredentials({ ...full, FIREBASE_STORAGE_BUCKET: " " })?.bucket).toBe(PHOTO_BUCKET_DEFAULT);
  });
});

test("firebaseDownloadUrl encodes the path and carries the token", () => {
  expect(firebaseDownloadUrl("b", "uploads/u1/x.jpg", "t")).toBe(
    "https://firebasestorage.googleapis.com/v0/b/b/o/uploads%2Fu1%2Fx.jpg?alt=media&token=t",
  );
});

describe("createPhotoSigner", () => {
  const expires = new Date(Date.UTC(2026, 11, 3, 12, 10));
  const params = {
    path: "uploads/u1/flocks/f1/breeds/b1-x.jpg",
    contentType: "image/jpeg",
    size: 204800,
    token: "tok",
    expiresAt: expires,
  };

  function fakeBucket(getSignedUrl = mock(async (_opts: unknown): Promise<[string]> => ["https://signed"])) {
    const file = mock((_path: string) => ({ getSignedUrl }));
    const bucket = { name: "bucket-name", file } as unknown as PhotoBucket;
    return { bucket, file, getSignedUrl };
  }

  test("signs a V4 write for the path with the MIME, download token, size range and expiry", async () => {
    const { bucket, file, getSignedUrl } = fakeBucket();
    const sign = createPhotoSigner(async () => bucket);
    const result = await sign(params);

    expect(file).toHaveBeenCalledTimes(1);
    expect(file.mock.calls[0]?.[0]).toBe(params.path);
    expect(getSignedUrl).toHaveBeenCalledTimes(1);
    expect(getSignedUrl.mock.calls[0]?.[0]).toEqual({
      version: "v4",
      action: "write",
      expires,
      contentType: "image/jpeg",
      extensionHeaders: {
        "x-goog-meta-firebaseStorageDownloadTokens": "tok",
        "x-goog-content-length-range": "1,204800",
      },
    });
    expect((getSignedUrl.mock.calls[0]?.[0] as { expires: Date }).expires).toBe(expires);
    expect(result).toEqual({
      url: "https://signed",
      headers: {
        "x-goog-meta-firebaseStorageDownloadTokens": "tok",
        "x-goog-content-length-range": "1,204800",
        "Content-Type": "image/jpeg",
      },
      bucket: "bucket-name",
    });
  });

  test("no bucket configured is null and nothing is signed", async () => {
    const { file } = fakeBucket();
    const sign = createPhotoSigner(async () => null);
    expect(await sign(params)).toBeNull();
    expect(file).not.toHaveBeenCalled();
  });

  test("a signing failure rejects", async () => {
    const { bucket } = fakeBucket(
      mock(async (_opts: unknown): Promise<[string]> => {
        throw new Error("denied");
      }),
    );
    const sign = createPhotoSigner(async () => bucket);
    await expect(sign(params)).rejects.toThrow("denied");
  });
});

describe("createPhotoStore", () => {
  function fakeBucket(opts: { exists?: boolean; metadata?: Record<string, unknown> } = {}) {
    const exists = mock(async (): Promise<[boolean]> => [opts.exists ?? true]);
    const getMetadata = mock(async (): Promise<[Record<string, unknown>]> => [
      opts.metadata ?? { size: "2048", contentType: "image/jpeg" },
    ]);
    const setMetadata = mock(async (_m: unknown): Promise<[unknown]> => [{}]);
    const file = mock((_path: string) => ({ exists, getMetadata, setMetadata }));
    const bucket = { name: "bucket-name", file } as unknown as PhotoBucket;
    return { bucket, file, exists, getMetadata, setMetadata };
  }

  test("no bucket configured is null", async () => {
    expect(await createPhotoStore(async () => null)()).toBeNull();
  });

  test("names the bucket", async () => {
    const { bucket } = fakeBucket();
    expect((await createPhotoStore(async () => bucket)())?.bucket).toBe("bucket-name");
  });

  test("stat reads the stored size and content type of the path", async () => {
    const { bucket, file } = fakeBucket();
    const store = (await createPhotoStore(async () => bucket)())!;
    expect(await store.stat("uploads/u1/x.jpg")).toEqual({ size: 2048, contentType: "image/jpeg" });
    expect(file.mock.calls.every((c) => c[0] === "uploads/u1/x.jpg")).toBe(true);
  });

  test("stat of a missing object is null and reads no metadata", async () => {
    const { bucket, getMetadata } = fakeBucket({ exists: false });
    const store = (await createPhotoStore(async () => bucket)())!;
    expect(await store.stat("uploads/u1/x.jpg")).toBeNull();
    expect(getMetadata).not.toHaveBeenCalled();
  });

  test("stat with no readable size or type reports them as unusable", async () => {
    const { bucket } = fakeBucket({ metadata: {} });
    const store = (await createPhotoStore(async () => bucket)())!;
    expect(await store.stat("p")).toEqual({ size: Number.NaN, contentType: "" });
  });

  test("setDownloadToken writes the Firebase token as custom metadata through the JSON API, guarded by the metageneration", async () => {
    const { bucket, file, setMetadata } = fakeBucket({ metadata: { size: "1", metageneration: "3" } });
    const store = (await createPhotoStore(async () => bucket)())!;
    expect(await store.setDownloadToken("uploads/u1/x.jpg", "tok")).toBe("tok");
    expect(file.mock.calls.at(-1)?.[0]).toBe("uploads/u1/x.jpg");
    expect(setMetadata).toHaveBeenCalledTimes(1);
    expect(setMetadata.mock.calls[0]?.[0]).toEqual({ metadata: { firebaseStorageDownloadTokens: "tok" } });
    expect((setMetadata.mock.calls[0] as unknown[])[1]).toEqual({ ifMetagenerationMatch: "3" });
  });

  test("setDownloadToken reuses a token already on the object and writes nothing", async () => {
    const { bucket, setMetadata } = fakeBucket({
      metadata: { metageneration: "2", metadata: { firebaseStorageDownloadTokens: "earlier,second" } },
    });
    const store = (await createPhotoStore(async () => bucket)())!;
    expect(await store.setDownloadToken("p", "tok")).toBe("earlier");
    expect(setMetadata).not.toHaveBeenCalled();
  });

  /** One object with GCS's metageneration precondition; each setMetadata waits for its own release. */
  function racingObject() {
    let meta: { metageneration: string; metadata: Record<string, string> } = { metageneration: "1", metadata: {} };
    const releases: Array<() => void> = [];
    const file = () => ({
      exists: async (): Promise<[boolean]> => [true],
      getMetadata: async () => [structuredClone(meta)] as [Record<string, unknown>],
      setMetadata: (m: { metadata: Record<string, string> }, o?: { ifMetagenerationMatch?: string }) =>
        new Promise<[unknown]>((resolve, reject) => {
          releases.push(() => {
            if (o?.ifMetagenerationMatch !== undefined && o.ifMetagenerationMatch !== meta.metageneration) {
              reject(Object.assign(new Error("Precondition Failed"), { code: 412 }));
              return;
            }
            meta = { metageneration: String(Number(meta.metageneration) + 1), metadata: { ...meta.metadata, ...m.metadata } };
            resolve([{}]);
          });
        }),
    });
    const bucket = { name: "b", file } as unknown as PhotoBucket;
    return { bucket, releases, token: () => meta.metadata.firebaseStorageDownloadTokens };
  }

  test("a stalled earlier write landing after a retry can't overwrite the retry's token", async () => {
    const { bucket, releases, token } = racingObject();
    const store = (await createPhotoStore(async () => bucket)())!;
    // A reads the object and its write stalls (its caller has timed out and moved on).
    const a = store.setDownloadToken("p", "tok-a");
    await Bun.sleep(0);
    // B, the retry, reads the same metageneration and its write lands first.
    const b = store.setDownloadToken("p", "tok-b");
    await Bun.sleep(0);
    releases[1]!();
    expect(await b).toBe("tok-b");
    // A lands late: the precondition refuses it, and it reports the token that won.
    releases[0]!();
    expect(await a.catch(() => "rejected")).toBe("tok-b");
    expect(token()).toBe("tok-b");
  });

  test("a write refused by the precondition with no token on the object rejects", async () => {
    const getMetadata = mock(async () => [{ metageneration: "1", metadata: {} }] as [Record<string, unknown>]);
    const setMetadata = mock(async () => {
      throw Object.assign(new Error("Precondition Failed"), { code: 412 });
    });
    const bucket = { name: "b", file: () => ({ getMetadata, setMetadata }) } as unknown as PhotoBucket;
    const store = (await createPhotoStore(async () => bucket)())!;
    await expect(store.setDownloadToken("p", "tok")).rejects.toThrow("Precondition Failed");
  });
});

describe("createPhotoStore: account cleanup", () => {
  function cleanupBucket(objects: Record<string, { body: string; updated: string }> = {}) {
    const deleteFiles = mock(async (_opts: unknown) => {});
    const save = mock(async (_data: string, _opts: unknown) => {});
    const remove = mock(async (_opts: unknown) => {});
    const paths: string[] = [];
    const file = mock((path: string) => {
      paths.push(path);
      return {
        save,
        delete: remove,
        download: async (): Promise<[Buffer]> => [Buffer.from(objects[path]?.body ?? "")],
      };
    });
    const getFiles = mock(async (opts: { prefix: string }) => [
      Object.entries(objects)
        .filter(([name]) => name.startsWith(opts.prefix))
        .map(([name, o]) => ({
          name,
          metadata: { updated: o.updated },
          download: async (): Promise<[Buffer]> => [Buffer.from(o.body)],
        })),
    ]);
    const bucket = { name: "bucket-name", file, deleteFiles, getFiles } as unknown as PhotoBucket;
    return { bucket, deleteFiles, save, remove, getFiles, paths };
  }

  test("deletePrefix deletes every object under the prefix, continuing past failures", async () => {
    const { bucket, deleteFiles } = cleanupBucket();
    const store = (await createPhotoStore(async () => bucket)())!;
    await store.deletePrefix("uploads/u1/");
    expect(deleteFiles).toHaveBeenCalledWith({ prefix: "uploads/u1/", force: true });
  });

  test("writeJson saves the value as JSON at the path", async () => {
    const { bucket, save, paths } = cleanupBucket();
    const store = (await createPhotoStore(async () => bucket)())!;
    await store.writeJson("account-deletions/u1.json", { userId: "u1" });
    expect(paths.at(-1)).toBe("account-deletions/u1.json");
    expect(JSON.parse(save.mock.calls[0]![0])).toEqual({ userId: "u1" });
    expect(save.mock.calls[0]![1]).toMatchObject({ contentType: "application/json" });
  });

  test("listJson reads every JSON object under the prefix with its update time", async () => {
    const { bucket } = cleanupBucket({
      "account-deletions/u1.json": { body: '{"userId":"u1"}', updated: "2026-12-03T10:00:00.000Z" },
      "other/u2.json": { body: '{"userId":"u2"}', updated: "2026-12-03T11:00:00.000Z" },
    });
    const store = (await createPhotoStore(async () => bucket)())!;
    expect(await store.listJson("account-deletions/")).toEqual([
      { path: "account-deletions/u1.json", value: { userId: "u1" }, updated: "2026-12-03T10:00:00.000Z" },
    ]);
  });

  test("listJson skips an object that isn't valid JSON", async () => {
    const { bucket } = cleanupBucket({
      "account-deletions/bad.json": { body: "{not json", updated: "2026-12-03T10:00:00.000Z" },
      "account-deletions/u1.json": { body: '{"userId":"u1"}', updated: "2026-12-03T10:00:00.000Z" },
    });
    const store = (await createPhotoStore(async () => bucket)())!;
    expect((await store.listJson("account-deletions/")).map((e) => e.path)).toEqual(["account-deletions/u1.json"]);
  });

  test("deleteObject deletes the path, a missing one included", async () => {
    const { bucket, remove, paths } = cleanupBucket();
    const store = (await createPhotoStore(async () => bucket)())!;
    await store.deleteObject("account-deletions/u1.json");
    expect(paths.at(-1)).toBe("account-deletions/u1.json");
    expect(remove).toHaveBeenCalledWith({ ignoreNotFound: true });
  });
});
