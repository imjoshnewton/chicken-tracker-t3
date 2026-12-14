import { flockSavePayload, latitudeForZip, normalizeZip } from "@flocknerd/shared";

export const ZIP_ERROR = "Enter a 5-digit ZIP code, or leave it empty.";
export const ZIP_UNKNOWN_HINT = "We couldn't place this ZIP code, so the target uses a general US season.";

/**
 * Where the stored-ZIP lookup stands for the form. "loading": Save waits (saving now would clear the stored ZIP).
 * "failed": the lookup errored and the field is untouched, so Save proceeds and sends no `zip`. "ready" otherwise.
 */
export function zipLookupState(q: {
  storedZip: string | undefined;
  isError: boolean;
  touched: boolean;
}): "loading" | "failed" | "ready" {
  if (q.touched || q.storedZip !== undefined) return "ready";
  return q.isError ? "failed" : "loading";
}

/** The ZIP looks valid but isn't one we can place, so the target falls back to the default latitude. */
export function zipUnplaced(text: string): boolean {
  const zip = text.trim();
  return /^\d{5}$/.test(zip) && latitudeForZip(zip) === null;
}

type Draft = { name: string; description: string; type: string; zip: string };
type Flock = { id: string; imageUrl: string | null };
type Payload = Omit<ReturnType<typeof flockSavePayload>, "zip"> & { zip?: string };

/** The `updateFlock` input, or the ZIP error. `omitZip` sends no `zip`, so the server keeps the stored one. */
export function flockEditSubmission(
  draft: Draft,
  flock: Flock,
  omitZip: boolean,
): { ok: true; input: Payload } | { ok: false; error: "zip" } {
  const { zip: typed, ...rest } = flockSavePayload(draft, flock);
  if (omitZip) return { ok: true, input: rest };
  const zip = normalizeZip(typed);
  if (!zip.ok) return { ok: false, error: "zip" };
  return { ok: true, input: { ...rest, zip: zip.zip } };
}
