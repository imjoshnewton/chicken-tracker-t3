import { IMAGE_MAX_BYTES, imageExtension } from "@flocknerd/shared";

/** What the image picker hands back: the fields the upload needs. */
export type PickedPhoto = { uri: string; mimeType?: string | null; fileSize?: number | null };

/** Where a photo belongs. A new breed has no `breedId` (the server names a draft). */
export type PhotoTarget = { flockId: string; breedId?: string };

export class PhotoUploadError extends Error {
  readonly reason: "type" | "size" | "request" | "upload";
  constructor(reason: "type" | "size" | "request" | "upload") {
    super(`Photo upload failed: ${reason}`);
    this.name = "PhotoUploadError";
    this.reason = reason;
  }
}

/** A picked photo's content type when it is uploadable; its size is checked only when the picker knows it. */
export function checkPhoto(p: PickedPhoto): { ok: true; contentType: string } | { ok: false; reason: "type" | "size" } {
  const contentType = p.mimeType;
  if (!contentType || imageExtension(contentType) === null) return { ok: false, reason: "type" };
  if (typeof p.fileSize === "number" && p.fileSize > IMAGE_MAX_BYTES) return { ok: false, reason: "size" };
  return { ok: true, contentType };
}

export type PhotoUploadDeps = {
  request(input: {
    flockId: string;
    breedId?: string;
    contentType: string;
    size: number;
  }): Promise<{ uploadUrl: string; headers: Record<string, string>; path: string }>;
  /** After the PUT: the server sets the object's download token and returns the URL to save. */
  confirm(input: { flockId: string; breedId?: string; path: string }): Promise<{ downloadUrl: string }>;
  read(uri: string): Promise<{ size: number; body: unknown }>;
  put(url: string, headers: Record<string, string>, body: unknown): Promise<{ ok: boolean; status: number }>;
};

/**
 * Checks the photo, reads its bytes (checking their real size), asks the server for a signed upload sized to
 * exactly those bytes, PUTs them with the returned headers, then has the server confirm the object. Resolves the
 * download URL the confirm returns, to save with the breed. The caller's session guard covers every step.
 */
export async function uploadBreedPhoto(p: PickedPhoto, target: PhotoTarget, deps: PhotoUploadDeps): Promise<string> {
  const checked = checkPhoto(p);
  if (!checked.ok) throw new PhotoUploadError(checked.reason);

  let file: { size: number; body: unknown };
  try {
    file = await deps.read(p.uri);
  } catch {
    throw new PhotoUploadError("upload");
  }
  if (file.size > IMAGE_MAX_BYTES) throw new PhotoUploadError("size");
  // An empty or unreadable file can't be uploaded (the server wants a positive size).
  if (!(file.size > 0)) throw new PhotoUploadError("upload");

  const breed = target.breedId !== undefined ? { breedId: target.breedId } : {};
  let signed: { uploadUrl: string; headers: Record<string, string>; path: string };
  try {
    signed = await deps.request({
      flockId: target.flockId,
      ...breed,
      contentType: checked.contentType,
      size: file.size,
    });
  } catch {
    throw new PhotoUploadError("request");
  }

  let res: { ok: boolean; status: number };
  try {
    res = await deps.put(signed.uploadUrl, signed.headers, file.body);
  } catch {
    throw new PhotoUploadError("upload");
  }
  if (!res.ok) throw new PhotoUploadError("upload");

  try {
    const confirmed = await deps.confirm({ flockId: target.flockId, ...breed, path: signed.path });
    return confirmed.downloadUrl;
  } catch {
    throw new PhotoUploadError("request");
  }
}

/** `preview` is the local photo being (or already) uploaded; `null` for both means the stored photo stays. */
export type PhotoState = { busy: boolean; preview: string | null; uploaded: string | null };

export type PhotoChooseResult = "uploaded" | "failed" | "cancelled" | "ignored" | "stale";

export type PhotoSession = {
  choose(target: PhotoTarget): Promise<PhotoChooseResult>;
  busy(): boolean;
  uploaded(): string | null;
  invalidate(): void;
};

/**
 * One photo slot for a form's life. `choose` takes the guard synchronously before the picker opens, and every
 * outcome first checks that the presentation it started in is still current: `invalidate` (dismissal or a
 * new target) makes later picker results and upload settles stale, with no state change and no callbacks.
 */
export function createPhotoSession(deps: {
  pickImage(): Promise<PickedPhoto | null>;
  upload(p: PickedPhoto, target: PhotoTarget): Promise<string>;
  onChange(s: PhotoState): void;
  onFailed(reason: PhotoUploadError["reason"] | "picker"): void;
}): PhotoSession {
  let token = {};
  let state: PhotoState = { busy: false, preview: null, uploaded: null };
  const emit = (next: PhotoState) => {
    state = next;
    deps.onChange(state);
  };

  const choose = async (target: PhotoTarget): Promise<PhotoChooseResult> => {
    if (state.busy) return "ignored";
    const mine = token;
    const captured: PhotoTarget = { ...target };
    emit({ ...state, busy: true });
    const current = () => token === mine;

    let picked: PickedPhoto | null;
    try {
      picked = await deps.pickImage();
    } catch {
      if (!current()) return "stale";
      emit({ ...state, busy: false });
      deps.onFailed("picker");
      return "failed";
    }
    if (!current()) return "stale";
    if (picked === null) {
      emit({ ...state, busy: false });
      return "cancelled";
    }

    emit({ ...state, preview: picked.uri });
    let url: string;
    try {
      url = await deps.upload(picked, captured);
    } catch (e) {
      if (!current()) return "stale";
      emit({ busy: false, preview: null, uploaded: null });
      deps.onFailed(e instanceof PhotoUploadError ? e.reason : "upload");
      return "failed";
    }
    if (!current()) return "stale";
    emit({ busy: false, preview: picked.uri, uploaded: url });
    return "uploaded";
  };

  return {
    choose,
    busy: () => state.busy,
    uploaded: () => state.uploaded,
    invalidate: () => {
      token = {};
      emit({ busy: false, preview: null, uploaded: null });
    },
  };
}

/**
 * The save payload with the uploaded photo's URL. With nothing uploaded it is unchanged: an update keeps the
 * stored `imageUrl` `breedSavePayload` set, and a create has none.
 */
export function breedPayloadWithPhoto<P extends object>(payload: P, uploaded: string | null): P & { imageUrl?: string } {
  if (uploaded === null) return payload as P & { imageUrl?: string };
  return { ...payload, imageUrl: uploaded };
}
