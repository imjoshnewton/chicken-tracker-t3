import { DEFAULT_LATITUDE } from "./season";
import { ZIP3_LATITUDE } from "./zip3-latitudes";

export { ZIP3_LATITUDE };

export function normalizeZip(text: string): { ok: true; zip: string } | { ok: false } {
  const zip = text.trim();
  if (zip === "") return { ok: true, zip: "" };
  return /^\d{5}$/.test(zip) ? { ok: true, zip } : { ok: false };
}

export function latitudeForZip(zip: string | null | undefined): number | null {
  const z = zip?.trim();
  if (!z || !/^\d{5}$/.test(z)) return null;
  return ZIP3_LATITUDE[z.slice(0, 3)] ?? null;
}

export function flockLatitude(zip: string | null | undefined): number {
  return latitudeForZip(zip) ?? DEFAULT_LATITUDE;
}
