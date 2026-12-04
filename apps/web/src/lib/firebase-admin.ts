/**
 * Server-only Firebase Storage access for photo uploads. The service-account credentials are
 * read here and never leave the server: callers get a short-lived signed URL, nothing more.
 */

/** The app's existing Storage bucket, used unless FIREBASE_STORAGE_BUCKET names another. */
export const PHOTO_BUCKET_DEFAULT = "chicken-tracker-83ef8.appspot.com";

export type FirebaseCredentials = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
  bucket: string;
};

const present = (value: string | undefined): value is string => typeof value === "string" && value.trim() !== "";

/** The admin credentials from an environment, or null when any of them is missing or blank. */
export function firebaseCredentials(source: Record<string, string | undefined>): FirebaseCredentials | null {
  const projectId = source.FIREBASE_PROJECT_ID;
  const clientEmail = source.FIREBASE_CLIENT_EMAIL;
  const privateKey = source.FIREBASE_PRIVATE_KEY;
  if (!present(projectId) || !present(clientEmail) || !present(privateKey)) return null;
  const bucket = source.FIREBASE_STORAGE_BUCKET;
  return {
    projectId,
    clientEmail,
    privateKey: privateKey.replace(/\\n/g, "\n"),
    bucket: present(bucket) ? bucket : PHOTO_BUCKET_DEFAULT,
  };
}

/** The public download URL Firebase serves for an object carrying the given download token. */
export function firebaseDownloadUrl(bucket: string, path: string, token: string): string {
  return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(path)}?alt=media&token=${encodeURIComponent(token)}`;
}

/** The part of a Storage bucket the signer and the photo store use. */
export type PhotoBucket = {
  name: string;
  file(path: string): {
    getSignedUrl(opts: {
      version: "v4";
      action: "write";
      expires: Date;
      contentType: string;
      extensionHeaders: Record<string, string>;
    }): Promise<[string]>;
    exists(): Promise<[boolean]>;
    getMetadata(): Promise<
      [
        {
          size?: string | number;
          contentType?: string;
          metageneration?: string | number;
          metadata?: Record<string, string | null | undefined>;
        },
        ...unknown[],
      ]
    >;
    setMetadata(
      metadata: { metadata: Record<string, string> },
      options?: { ifMetagenerationMatch?: string | number },
    ): Promise<unknown>;
    save(data: string, opts: { contentType: string; resumable: false }): Promise<unknown>;
    download(): Promise<[Buffer]>;
    delete(opts: { ignoreNotFound: true }): Promise<unknown>;
  };
  deleteFiles(opts: { prefix: string; force: true }): Promise<unknown>;
  getFiles(opts: { prefix: string }): Promise<
    [Array<{ name: string; metadata: { updated?: string }; download(): Promise<[Buffer]> }>, ...unknown[]]
  >;
};

export type PhotoSignParams = {
  path: string;
  contentType: string;
  /** The declared size in bytes; the upload must be exactly this many bytes, and at least 1. */
  size: number;
  token: string;
  expiresAt: Date;
};

export type SignedPhotoUpload = { url: string; headers: Record<string, string>; bucket: string };

/**
 * A signer for single-object PUT uploads. The signature covers the content type, the download
 * token metadata and the declared size (1 byte at least), so the uploader must send exactly those headers.
 * Null when no bucket is configured.
 */
export function createPhotoSigner(
  getBucket: () => Promise<PhotoBucket | null>,
): (p: PhotoSignParams) => Promise<SignedPhotoUpload | null> {
  return async ({ path, contentType, size, token, expiresAt }) => {
    const bucket = await getBucket();
    if (!bucket) return null;
    const extensionHeaders = {
      "x-goog-meta-firebaseStorageDownloadTokens": token,
      "x-goog-content-length-range": `1,${size}`,
    };
    const [url] = await bucket.file(path).getSignedUrl({
      version: "v4",
      action: "write",
      expires: expiresAt,
      contentType,
      extensionHeaders,
    });
    return { url, headers: { ...extensionHeaders, "Content-Type": contentType }, bucket: bucket.name };
  };
}

/** What the store reports about an uploaded object. A size or type it can't read is NaN or "". */
export type StoredPhoto = { size: number; contentType: string };

/** Read and finish an uploaded photo object. */
export type PhotoStore = {
  bucket: string;
  /** The object's stored size and content type, or null when there is no such object. */
  stat(path: string): Promise<StoredPhoto | null>;
  /**
   * Gives the object a Firebase download token and resolves the token in effect, which is the one to serve.
   * Idempotent: a token already on the object (under the exact `firebaseStorageDownloadTokens` key) is reused.
   * Otherwise `token` is written through the JSON API, so the key is stored exactly whatever happened to the
   * upload's headers, guarded by the metageneration just read. A slower, older call therefore can't overwrite
   * a token a later call already set: its write is refused, and it resolves the token that won.
   */
  setDownloadToken(path: string, token: string): Promise<string>;
  /** Deletes every object under the prefix (continuing past individual failures, then rejecting). */
  deletePrefix(prefix: string): Promise<void>;
  /** Writes `value` as a JSON object at the path, replacing any object there. */
  writeJson(path: string, value: unknown): Promise<void>;
  /** Every object under the prefix that parses as JSON, with its last update time. */
  listJson(prefix: string): Promise<{ path: string; value: unknown; updated: string }[]>;
  /** Deletes the object; a missing one is not an error. */
  deleteObject(path: string): Promise<void>;
};

/** The first Firebase download token in custom metadata (Firebase keeps a comma-separated list), if any. */
function firstDownloadToken(metadata: Record<string, string | null | undefined> | undefined): string | null {
  const first = metadata?.firebaseStorageDownloadTokens?.split(",")[0]?.trim();
  return first ? first : null;
}

/** A GCS precondition failure (HTTP 412). */
const isPreconditionFailed = (error: unknown) =>
  typeof error === "object" && error !== null && (error as { code?: unknown }).code === 412;

/** A photo store over the configured bucket; null when no bucket is configured. */
export function createPhotoStore(getBucket: () => Promise<PhotoBucket | null>): () => Promise<PhotoStore | null> {
  return async () => {
    const bucket = await getBucket();
    if (!bucket) return null;
    return {
      bucket: bucket.name,
      stat: async (path) => {
        const file = bucket.file(path);
        const [exists] = await file.exists();
        if (!exists) return null;
        const [metadata] = await file.getMetadata();
        const size = metadata.size === undefined ? Number.NaN : Number(metadata.size);
        return { size, contentType: typeof metadata.contentType === "string" ? metadata.contentType : "" };
      },
      setDownloadToken: async (path, token) => {
        const file = bucket.file(path);
        const [current] = await file.getMetadata();
        const existing = firstDownloadToken(current.metadata);
        if (existing) return existing;
        const precondition =
          current.metageneration === undefined ? undefined : { ifMetagenerationMatch: current.metageneration };
        try {
          await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } }, precondition);
          return token;
        } catch (error) {
          if (!isPreconditionFailed(error)) throw error;
          // Another call wrote first: serve its token.
          const [after] = await file.getMetadata();
          const winner = firstDownloadToken(after.metadata);
          if (winner) return winner;
          throw error;
        }
      },
      deletePrefix: async (prefix) => {
        await bucket.deleteFiles({ prefix, force: true });
      },
      writeJson: async (path, value) => {
        await bucket.file(path).save(JSON.stringify(value), { contentType: "application/json", resumable: false });
      },
      listJson: async (prefix) => {
        const [files] = await bucket.getFiles({ prefix });
        const entries = await Promise.all(
          files.map(async (file) => {
            const [body] = await file.download();
            let value: unknown;
            try {
              value = JSON.parse(body.toString("utf8"));
            } catch {
              return null; // Not JSON: skipped, so one corrupt object can't hide the rest.
            }
            return { path: file.name, value, updated: file.metadata.updated ?? "" };
          }),
        );
        return entries.filter((entry): entry is NonNullable<typeof entry> => entry !== null);
      },
      deleteObject: async (path) => {
        await bucket.file(path).delete({ ignoreNotFound: true });
      },
    };
  };
}

const PHOTO_APP_NAME = "flocknerd-photos";

/** The configured photo bucket, or null when the admin credentials aren't set. */
async function adminBucket(): Promise<PhotoBucket | null> {
  const creds = firebaseCredentials(process.env);
  if (!creds) return null;
  const { cert, getApps, initializeApp } = await import("firebase-admin/app");
  const { getStorage } = await import("firebase-admin/storage");
  const app =
    getApps().find((existing) => existing.name === PHOTO_APP_NAME) ??
    initializeApp(
      {
        credential: cert({
          projectId: creds.projectId,
          clientEmail: creds.clientEmail,
          privateKey: creds.privateKey,
        }),
        storageBucket: creds.bucket,
      },
      PHOTO_APP_NAME,
    );
  return getStorage(app).bucket(creds.bucket) as unknown as PhotoBucket;
}

export const signPhotoUpload = createPhotoSigner(adminBucket);
export const photoStore = createPhotoStore(adminBucket);
