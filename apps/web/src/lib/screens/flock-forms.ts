import { FLOCK_TEXT_MAX, flockSavePayload, IMAGE_EXTENSIONS, IMAGE_MAX_BYTES, normalizeZip } from "@flocknerd/shared";

export { IMAGE_MAX_BYTES };

/** The `accept` list for the photo input. */
export const IMAGE_ACCEPT = Object.keys(IMAGE_EXTENSIONS).join(",");

/** Why a picked photo can't be uploaded, or null when it can. */
export function imageFileError(f: { type: string; size: number }): "type" | "size" | null {
  if (!(f.type in IMAGE_EXTENSIONS)) return "type";
  if (f.size > IMAGE_MAX_BYTES) return "size";
  return null;
}

/** Where a photo is stored: `uploads/{userId}/{id}.{ext}` (the legacy forms' layout). */
export function imageUploadPath(userId: string, id: string, f: { type: string }): string {
  const ext = IMAGE_EXTENSIONS[f.type] ?? f.type.split("/")[1] ?? "img";
  return `uploads/${userId}/${id}.${ext}`;
}

// ── Edit flock ───────────────────────────────────────────────────────────────

export type FlockFormState = { name: string; description: string; type: string; zip: string };

/** The stored type is kept as is: none stays unset (""), and a type outside the chips (onboarding's) stays too. */
export function flockFormFrom(f: {
  name: string;
  description: string | null;
  type: string | null;
  zip?: string | null;
}): FlockFormState {
  return { name: f.name, description: f.description ?? "", type: f.type ?? "", zip: f.zip ?? "" };
}

export function flockSubmission(
  s: FlockFormState,
  flock: { id: string; imageUrl: string | null },
  uploaded: string | null,
  /** The stored ZIP couldn't be read and the field is untouched: send no `zip`, so the server keeps it. */
  omitZip = false,
):
  | { ok: true; input: { id: string; name: string; description: string; type: string; imageUrl: string; zip?: string } }
  | { ok: false; error: "name" | "long" | "zip" } {
  const payload = flockSavePayload(s, flock);
  if (payload.name === "") return { ok: false, error: "name" };
  if (payload.name.length > FLOCK_TEXT_MAX || payload.description.length > FLOCK_TEXT_MAX) return { ok: false, error: "long" };
  const { zip: _typed, ...rest } = payload;
  const base = { ...rest, imageUrl: uploaded ?? flock.imageUrl ?? "" };
  if (omitZip) return { ok: true, input: base };
  const zip = normalizeZip(payload.zip);
  if (!zip.ok) return { ok: false, error: "zip" };
  return { ok: true, input: { ...base, zip: zip.zip } };
}

// ── Breed form ───────────────────────────────────────────────────────────────

export { breedFormFrom, breedSubmission, editYearText, flockTypeChoices, type BreedFormState } from "@flocknerd/shared";

/** The id half of a breed photo's upload path: the breed's id, or one per dialog opening for a new breed. */
export function breedPhotoTarget(existing: { id: string } | null, draftId: string): string {
  return existing ? existing.id : `breed-draft-${draftId}`;
}

// ── Submission ───────────────────────────────────────────────────────────────

/** One Save / Delete at a time: a `run` while another is pending returns undefined without calling `fn`. */
export function createSubmitGuard(): { run<T>(fn: () => Promise<T>): Promise<T | undefined>; busy(): boolean } {
  let pending = false;
  return {
    async run<T>(fn: () => Promise<T>): Promise<T | undefined> {
      if (pending) return undefined;
      pending = true;
      try {
        return await fn();
      } finally {
        pending = false;
      }
    },
    busy: () => pending,
  };
}

export function breedStillListed(id: string, breeds: { id: string; deleted: boolean }[]): boolean {
  return breeds.some((b) => b.id === id && !b.deleted);
}

export type BreedSaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "failed" }
  | { kind: "verifying" }
  | { kind: "verifyFailed" }
  | { kind: "saved" }
  | { kind: "goneElsewhere" };

/**
 * A breed save. The mutation is sent once; its success is never followed by another send. An edit is then checked
 * against a fresh read of the flock's live breeds (the server accepts a write to a breed deleted elsewhere), and a
 * failed check is retried read-only with `retryVerify`.
 */
export function createBreedSaveFlow(deps: {
  send(): Promise<unknown>;
  verify(): Promise<{ id: string; deleted: boolean }[]>;
  breedId: string | null;
  onChange(s: BreedSaveState): void;
}): { save(): Promise<void>; retryVerify(): Promise<void> } {
  let state: BreedSaveState = { kind: "idle" };
  const set = (s: BreedSaveState) => {
    state = s;
    deps.onChange(s);
  };

  async function check(breedId: string) {
    set({ kind: "verifying" });
    try {
      const rows = await deps.verify();
      set({ kind: breedStillListed(breedId, rows) ? "saved" : "goneElsewhere" });
    } catch {
      set({ kind: "verifyFailed" });
    }
  }

  return {
    async save() {
      if (state.kind !== "idle" && state.kind !== "failed") return;
      set({ kind: "saving" });
      try {
        await deps.send();
      } catch {
        set({ kind: "failed" });
        return;
      }
      if (deps.breedId === null) set({ kind: "saved" });
      else await check(deps.breedId);
    },
    async retryVerify() {
      if (state.kind !== "verifyFailed" || deps.breedId === null) return;
      await check(deps.breedId);
    },
  };
}

export type UploadOutcome = "ok" | "failed";

/**
 * Tracks a photo upload so Save can wait for it: `start` when it begins, `uploaded` when its URL arrives, `end` when
 * it settles. `settled()` resolves the running upload's outcome, else "failed" while the last upload failed, else
 * "ok". A failure stays until a new upload starts (and succeeds) or `discard` drops the failed pick.
 */
export function createUploadTracker(): {
  start(): void;
  uploaded(): void;
  end(): void;
  discard(): void;
  settled(): Promise<UploadOutcome>;
} {
  let running: { promise: Promise<UploadOutcome>; resolve(o: UploadOutcome): void; ok: boolean } | null = null;
  let failed = false;
  return {
    start() {
      if (running) return;
      let resolve!: (o: UploadOutcome) => void;
      const promise = new Promise<UploadOutcome>((r) => {
        resolve = r;
      });
      running = { promise, resolve, ok: false };
      failed = false;
    },
    uploaded() {
      if (running) running.ok = true;
    },
    end() {
      const r = running;
      if (!r) return;
      running = null;
      failed = !r.ok;
      r.resolve(r.ok ? "ok" : "failed");
    },
    discard() {
      if (!running) failed = false;
    },
    settled: () => running?.promise ?? Promise.resolve(failed ? "failed" : "ok"),
  };
}

/** Waits for the photo upload; true when Save may send, else calls `refuse` (the upload failed) and returns false. */
export async function photoGate(settled: () => Promise<UploadOutcome>, refuse: () => void): Promise<boolean> {
  if ((await settled()) === "ok") return true;
  refuse();
  return false;
}
