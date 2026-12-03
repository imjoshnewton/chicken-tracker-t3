import { describe, expect, mock, test } from "bun:test";
import {
  PHOTO_BUCKET_DEFAULT,
  createPhotoSigner,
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
    maxBytes: 5242880,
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
        "x-goog-content-length-range": "0,5242880",
      },
    });
    expect((getSignedUrl.mock.calls[0]?.[0] as { expires: Date }).expires).toBe(expires);
    expect(result).toEqual({
      url: "https://signed",
      headers: {
        "x-goog-meta-firebaseStorageDownloadTokens": "tok",
        "x-goog-content-length-range": "0,5242880",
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
