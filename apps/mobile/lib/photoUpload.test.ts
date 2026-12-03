import { describe, expect, it } from "bun:test";

import { breedSavePayload, IMAGE_MAX_BYTES, type BreedDraft } from "@flocknerd/shared";

import {
  breedPayloadWithPhoto,
  checkPhoto,
  createPhotoSession,
  PhotoUploadError,
  uploadBreedPhoto,
  type PhotoState,
  type PhotoTarget,
  type PickedPhoto,
} from "./photoUpload";

const SIX_MB = 6 * 1024 * 1024;
const jpeg: PickedPhoto = { uri: "file:///a.jpg", mimeType: "image/jpeg", fileSize: 1234 };

type Call = { name: string; args: unknown[] };

function fakeDeps(overrides: Partial<Parameters<typeof uploadBreedPhoto>[2]> = {}) {
  const calls: Call[] = [];
  const body = { blob: true };
  const deps: Parameters<typeof uploadBreedPhoto>[2] = {
    request: async (input) => {
      calls.push({ name: "request", args: [input] });
      return {
        uploadUrl: "https://upload.example/put",
        headers: { "Content-Type": "image/jpeg", "x-goog-meta": "m" },
        path: "uploads/u1/flocks/f1/breeds/b1-x.jpg",
        downloadUrl: "https://dl.example/unconfirmed",
      };
    },
    confirm: async (input) => {
      calls.push({ name: "confirm", args: [input] });
      return { downloadUrl: "https://dl.example/photo" };
    },
    read: async (uri) => {
      calls.push({ name: "read", args: [uri] });
      return { size: 2048, body };
    },
    put: async (url, headers, b) => {
      calls.push({ name: "put", args: [url, headers, b] });
      return { ok: true, status: 200 };
    },
    ...overrides,
  };
  return { deps, calls, body };
}

async function reasonOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PhotoUploadError);
    return (e as PhotoUploadError).reason;
  }
  throw new Error("expected a rejection");
}

describe("checkPhoto", () => {
  it("accepts the uploadable types and rejects a missing type", () => {
    expect(checkPhoto(jpeg)).toEqual({ ok: true, contentType: "image/jpeg" });
    expect(checkPhoto({ uri: "x", mimeType: null })).toEqual({ ok: false, reason: "type" });
    expect(checkPhoto({ uri: "x" })).toEqual({ ok: false, reason: "type" });
    expect(checkPhoto({ uri: "x", mimeType: "image/heic" })).toEqual({ ok: false, reason: "type" });
  });

  it("checks the size only when it is known", () => {
    expect(checkPhoto({ ...jpeg, fileSize: IMAGE_MAX_BYTES })).toEqual({ ok: true, contentType: "image/jpeg" });
    expect(checkPhoto({ ...jpeg, fileSize: IMAGE_MAX_BYTES + 1 })).toEqual({ ok: false, reason: "size" });
    expect(checkPhoto({ ...jpeg, fileSize: null })).toEqual({ ok: true, contentType: "image/jpeg" });
  });
});

describe("uploadBreedPhoto", () => {
  const target: PhotoTarget = { flockId: "f1", breedId: "b1" };

  it("rejects image/heic before requesting or reading", async () => {
    const { deps, calls } = fakeDeps();
    expect(await reasonOf(uploadBreedPhoto({ ...jpeg, mimeType: "image/heic" }, target, deps))).toBe("type");
    expect(calls).toEqual([]);
  });

  it("rejects a 6 MB fileSize", async () => {
    const { deps, calls } = fakeDeps();
    expect(await reasonOf(uploadBreedPhoto({ ...jpeg, fileSize: SIX_MB }, target, deps))).toBe("size");
    expect(calls).toEqual([]);
  });

  it("rejects an unknown fileSize that reads as 6 MB, without requesting", async () => {
    const { deps, calls } = fakeDeps({
      read: async (uri) => {
        calls.push({ name: "read", args: [uri] });
        return { size: SIX_MB, body: {} };
      },
    });
    expect(await reasonOf(uploadBreedPhoto({ ...jpeg, fileSize: undefined }, target, deps))).toBe("size");
    expect(calls.map((c) => c.name)).toEqual(["read"]);
  });

  it("requests with the read size, puts the body with the returned URL and headers verbatim, then confirms", async () => {
    const { deps, calls, body } = fakeDeps();
    const url = await uploadBreedPhoto(jpeg, target, deps);
    expect(url).toBe("https://dl.example/photo");
    expect(calls.map((c) => c.name)).toEqual(["read", "request", "put", "confirm"]);
    expect(calls[0]!.args).toEqual(["file:///a.jpg"]);
    expect(calls[1]!.args[0]).toEqual({ flockId: "f1", breedId: "b1", contentType: "image/jpeg", size: 2048 });
    expect(calls[2]!.args).toEqual([
      "https://upload.example/put",
      { "Content-Type": "image/jpeg", "x-goog-meta": "m" },
      body,
    ]);
    expect(calls[2]!.args[2]).toBe(body);
    expect(calls[3]!.args[0]).toEqual({ flockId: "f1", breedId: "b1", path: "uploads/u1/flocks/f1/breeds/b1-x.jpg" });
  });

  it("resolves the confirmed URL, never the one handed out before the upload", async () => {
    const { deps } = fakeDeps();
    expect(await uploadBreedPhoto(jpeg, target, deps)).not.toBe("https://dl.example/unconfirmed");
  });

  it("throws request when the confirm rejects, after the PUT", async () => {
    const { deps, calls } = fakeDeps({
      confirm: async (input) => {
        calls.push({ name: "confirm", args: [input] });
        throw new Error("INTERNAL_SERVER_ERROR");
      },
    });
    expect(await reasonOf(uploadBreedPhoto(jpeg, target, deps))).toBe("request");
    expect(calls.map((c) => c.name)).toEqual(["read", "request", "put", "confirm"]);
  });

  it("does not confirm when the PUT fails", async () => {
    const { deps, calls } = fakeDeps({ put: async () => ({ ok: false, status: 403 }) });
    expect(await reasonOf(uploadBreedPhoto(jpeg, target, deps))).toBe("upload");
    expect(calls.map((c) => c.name)).toEqual(["read", "request"]);
  });

  it("omits breedId for a new breed", async () => {
    const { deps, calls } = fakeDeps();
    await uploadBreedPhoto(jpeg, { flockId: "f1" }, deps);
    expect(calls[1]!.args[0]).toEqual({ flockId: "f1", contentType: "image/jpeg", size: 2048 });
    expect(Object.keys(calls[1]!.args[0] as object)).not.toContain("breedId");
    expect(calls[3]!.args[0]).toEqual({ flockId: "f1", path: "uploads/u1/flocks/f1/breeds/b1-x.jpg" });
    expect(Object.keys(calls[3]!.args[0] as object)).not.toContain("breedId");
  });

  it("throws upload when the PUT is not ok", async () => {
    const { deps } = fakeDeps({ put: async () => ({ ok: false, status: 403 }) });
    expect(await reasonOf(uploadBreedPhoto(jpeg, target, deps))).toBe("upload");
  });

  it("throws upload when the PUT rejects", async () => {
    const { deps } = fakeDeps({ put: async () => Promise.reject(new Error("network")) });
    expect(await reasonOf(uploadBreedPhoto(jpeg, target, deps))).toBe("upload");
  });

  it("throws request when the request rejects", async () => {
    const { deps, calls } = fakeDeps({ request: async () => Promise.reject(new Error("BAD_REQUEST")) });
    expect(await reasonOf(uploadBreedPhoto(jpeg, target, deps))).toBe("request");
    expect(calls.map((c) => c.name)).toEqual(["read"]);
  });

  it("throws upload when reading the file fails", async () => {
    const { deps, calls } = fakeDeps({ read: async () => Promise.reject(new Error("io")) });
    expect(await reasonOf(uploadBreedPhoto(jpeg, target, deps))).toBe("upload");
    expect(calls).toEqual([]);
  });
});

// ---------- session ----------

type Deferred<T> = { promise: Promise<T>; resolve(v: T): void; reject(e: unknown): void };
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function harness() {
  const pickers: Deferred<PickedPhoto | null>[] = [];
  const uploads: { photo: PickedPhoto; target: PhotoTarget; d: Deferred<string> }[] = [];
  const changes: PhotoState[] = [];
  const failures: string[] = [];
  const session = createPhotoSession({
    pickImage: () => {
      const d = deferred<PickedPhoto | null>();
      pickers.push(d);
      return d.promise;
    },
    upload: (photo, target) => {
      const d = deferred<string>();
      uploads.push({ photo, target, d });
      return d.promise;
    },
    onChange: (s) => changes.push(s),
    onFailed: (r) => failures.push(r),
  });
  return { session, pickers, uploads, changes, failures };
}

const A: PhotoTarget = { flockId: "f1", breedId: "bA" };
const B: PhotoTarget = { flockId: "f1", breedId: "bB" };
const photoA: PickedPhoto = { uri: "file:///A.jpg", mimeType: "image/jpeg", fileSize: 10 };
const photoB: PickedPhoto = { uri: "file:///B.jpg", mimeType: "image/jpeg", fileSize: 10 };

describe("createPhotoSession", () => {
  it("takes the guard synchronously: busy right after choose, and a double tap is ignored", async () => {
    const h = harness();
    const first = h.session.choose(A);
    expect(h.session.busy()).toBe(true);
    expect(h.changes.at(-1)).toEqual({ busy: true, preview: null, uploaded: null });
    expect(await h.session.choose(A)).toBe("ignored");
    expect(h.pickers.length).toBe(1);
    h.pickers[0]!.resolve(null);
    expect(await first).toBe("cancelled");
  });

  it("uploads to the captured target and records the URL", async () => {
    const h = harness();
    const target = { ...A };
    const p = h.session.choose(target);
    target.breedId = "mutated";
    h.pickers[0]!.resolve(photoA);
    await flush();
    expect(h.session.busy()).toBe(true);
    expect(h.changes.at(-1)).toEqual({ busy: true, preview: photoA.uri, uploaded: null });
    expect(h.uploads[0]!.target).toEqual(A);
    h.uploads[0]!.d.resolve("https://dl/A");
    expect(await p).toBe("uploaded");
    expect(h.session.uploaded()).toBe("https://dl/A");
    expect(h.session.busy()).toBe(false);
    expect(h.changes.at(-1)).toEqual({ busy: false, preview: photoA.uri, uploaded: "https://dl/A" });
  });

  it("dismissal during the picker makes the picked photo stale", async () => {
    const h = harness();
    const p = h.session.choose(A);
    h.session.invalidate();
    const afterInvalidate = h.changes.length;
    expect(h.changes.at(-1)).toEqual({ busy: false, preview: null, uploaded: null });
    h.pickers[0]!.resolve(photoA);
    expect(await p).toBe("stale");
    expect(h.uploads.length).toBe(0);
    expect(h.changes.length).toBe(afterInvalidate);
    expect(h.failures).toEqual([]);
  });

  it("target change during the picker: A is stale, B uploads to B", async () => {
    const h = harness();
    const a = h.session.choose(A);
    h.session.invalidate();
    const b = h.session.choose(B);
    h.pickers[0]!.resolve(photoA);
    expect(await a).toBe("stale");
    expect(h.uploads.length).toBe(0);
    expect(h.session.busy()).toBe(true);
    h.pickers[1]!.resolve(photoB);
    await flush();
    expect(h.uploads.length).toBe(1);
    expect(h.uploads[0]!.target).toEqual(B);
    h.uploads[0]!.d.resolve("https://dl/B");
    expect(await b).toBe("uploaded");
    expect(h.session.uploaded()).toBe("https://dl/B");
  });

  it("a stale cancel while B is busy changes nothing", async () => {
    const h = harness();
    const a = h.session.choose(A);
    h.session.invalidate();
    const b = h.session.choose(B);
    const before = h.changes.length;
    h.pickers[0]!.resolve(null);
    expect(await a).toBe("stale");
    expect(h.session.busy()).toBe(true);
    expect(h.changes.length).toBe(before);
    h.pickers[1]!.resolve(null);
    expect(await b).toBe("cancelled");
    expect(h.session.busy()).toBe(false);
  });

  it("a stale rejection while B is busy reports nothing, and B completes", async () => {
    const h = harness();
    const a = h.session.choose(A);
    h.session.invalidate();
    const b = h.session.choose(B);
    const before = h.changes.length;
    h.pickers[0]!.reject(new Error("picker"));
    expect(await a).toBe("stale");
    expect(h.failures).toEqual([]);
    expect(h.session.busy()).toBe(true);
    expect(h.changes.length).toBe(before);
    h.pickers[1]!.resolve(photoB);
    await flush();
    h.uploads[0]!.d.resolve("https://dl/B");
    expect(await b).toBe("uploaded");
    expect(h.session.uploaded()).toBe("https://dl/B");
    expect(h.failures).toEqual([]);
  });

  it("cancel releases the guard and keeps an earlier upload", async () => {
    const h = harness();
    const first = h.session.choose(A);
    h.pickers[0]!.resolve(photoA);
    await flush();
    h.uploads[0]!.d.resolve("https://dl/A");
    expect(await first).toBe("uploaded");
    const second = h.session.choose(A);
    h.pickers[1]!.resolve(null);
    expect(await second).toBe("cancelled");
    expect(h.session.busy()).toBe(false);
    expect(h.session.uploaded()).toBe("https://dl/A");
    expect(h.changes.at(-1)).toEqual({ busy: false, preview: photoA.uri, uploaded: "https://dl/A" });
  });

  it("a picker rejection reports picker and releases the guard", async () => {
    const h = harness();
    const p = h.session.choose(A);
    h.pickers[0]!.reject(new Error("permission"));
    expect(await p).toBe("failed");
    expect(h.failures).toEqual(["picker"]);
    expect(h.session.busy()).toBe(false);
    expect(h.uploads.length).toBe(0);
  });

  it("a picker that throws synchronously reports picker", async () => {
    const failures: string[] = [];
    const session = createPhotoSession({
      pickImage: () => {
        throw new Error("sync");
      },
      upload: async () => "x",
      onChange: () => {},
      onFailed: (r) => failures.push(r),
    });
    expect(await session.choose(A)).toBe("failed");
    expect(failures).toEqual(["picker"]);
    expect(session.busy()).toBe(false);
  });

  for (const outcome of ["resolves", "rejects"] as const) {
    it(`an upload for A that ${outcome} after reopening for B changes nothing`, async () => {
      const h = harness();
      const a = h.session.choose(A);
      h.pickers[0]!.resolve(photoA);
      await flush();
      expect(h.uploads.length).toBe(1);
      h.session.invalidate();
      const b = h.session.choose(B);
      h.pickers[1]!.resolve(photoB);
      await flush();
      h.uploads[1]!.d.resolve("https://dl/B");
      expect(await b).toBe("uploaded");
      const before = h.changes.length;
      if (outcome === "resolves") h.uploads[0]!.d.resolve("https://dl/A");
      else h.uploads[0]!.d.reject(new PhotoUploadError("upload"));
      expect(await a).toBe("stale");
      expect(h.changes.length).toBe(before);
      expect(h.failures).toEqual([]);
      expect(h.session.uploaded()).toBe("https://dl/B");
      expect(h.session.busy()).toBe(false);
    });
  }

  it("a replacement that fails drops the earlier upload, and the save keeps the stored photo", async () => {
    const h = harness();
    const first = h.session.choose(A);
    h.pickers[0]!.resolve(photoA);
    await flush();
    h.uploads[0]!.d.resolve("https://dl/A");
    expect(await first).toBe("uploaded");
    const second = h.session.choose(A);
    h.pickers[1]!.resolve(photoB);
    await flush();
    h.uploads[1]!.d.reject(new PhotoUploadError("request"));
    expect(await second).toBe("failed");
    expect(h.session.uploaded()).toBeNull();
    expect(h.session.busy()).toBe(false);
    expect(h.changes.at(-1)).toEqual({ busy: false, preview: null, uploaded: null });
    expect(h.failures).toEqual(["request"]);

    const payload = breedSavePayload(draft, { id: "bA", imageUrl: "https://stored/A" }, "f1");
    expect(breedPayloadWithPhoto(payload, h.session.uploaded()).imageUrl).toBe("https://stored/A");
  });

  it("a non-PhotoUploadError upload failure reports upload", async () => {
    const h = harness();
    const p = h.session.choose(A);
    h.pickers[0]!.resolve(photoA);
    await flush();
    h.uploads[0]!.d.reject(new Error("boom"));
    expect(await p).toBe("failed");
    expect(h.failures).toEqual(["upload"]);
  });

  it("invalidate resets an earlier upload", async () => {
    const h = harness();
    const p = h.session.choose(A);
    h.pickers[0]!.resolve(photoA);
    await flush();
    h.uploads[0]!.d.resolve("https://dl/A");
    await p;
    h.session.invalidate();
    expect(h.session.uploaded()).toBeNull();
    expect(h.session.busy()).toBe(false);
    expect(h.changes.at(-1)).toEqual({ busy: false, preview: null, uploaded: null });
  });
});

const draft: BreedDraft = { name: "Hen", breed: "Silkie", description: "", count: 3, averageProduction: 0.5 };

describe("breedPayloadWithPhoto", () => {
  it("keeps the stored imageUrl on an update when nothing was uploaded", () => {
    const payload = breedSavePayload(draft, { id: "b1", imageUrl: "https://stored" }, "f1");
    const out = breedPayloadWithPhoto(payload, null);
    expect(out).toEqual(payload);
    expect(out.imageUrl).toBe("https://stored");
  });

  it("adds no imageUrl to a create when nothing was uploaded", () => {
    const payload = breedSavePayload(draft, null, "f1");
    const out = breedPayloadWithPhoto(payload, null);
    expect(out).toEqual(payload);
    expect("imageUrl" in out).toBe(false);
  });

  it("sets the uploaded URL on either", () => {
    const update = breedSavePayload(draft, { id: "b1", imageUrl: "https://stored" }, "f1");
    const create = breedSavePayload(draft, null, "f1");
    expect(breedPayloadWithPhoto(update, "https://new")).toEqual({ ...update, imageUrl: "https://new" });
    expect(breedPayloadWithPhoto(create, "https://new")).toEqual({ ...create, imageUrl: "https://new" });
    expect(update.imageUrl).toBe("https://stored");
    expect("imageUrl" in create).toBe(false);
  });
});
