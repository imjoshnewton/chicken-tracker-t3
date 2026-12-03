import { flockTypeOptions } from "../constants";
import { FLOCK_TEXT_MAX } from "../limits";
import {
  breedDraftFrom,
  breedSavePayload,
  type BreedCreateInput,
  type BreedUpdateInput,
  type FlockBreed,
} from "./flock";
import { formatEggsPerYear, parseEggsPerYear } from "./laying-rate";

/** The type chips: the standard types, plus the stored type as its own chip when it is none of them. */
export function flockTypeChoices(stored: string | null): readonly { value: string; label: string }[] {
  if (!stored || flockTypeOptions.some((t) => t.value === stored)) return flockTypeOptions;
  return [...flockTypeOptions, { value: stored, label: stored }];
}

export type BreedFormState = {
  name: string;
  breed: string;
  description: string;
  countText: string;
  yearText: string;
  /** Sticky: once the eggs-per-year text differed from its initial value, it is parsed on save. */
  yearEdited: boolean;
};

export const BREED_FORM_MESSAGES = {
  breed: "Enter the breed.",
  count: "Enter a whole number of hens.",
  rate: "Enter eggs per year, like 280 or 250–300.",
  long: "Keep each field under 255 characters.",
} as const;

export function breedFormFrom(b?: FlockBreed): BreedFormState {
  const d = breedDraftFrom(b);
  return {
    name: d.name,
    breed: d.breed,
    description: d.description,
    countText: b ? String(d.count) : "",
    yearText: b ? formatEggsPerYear(d.averageProduction) : "",
    yearEdited: false,
  };
}

/** The only way the eggs-per-year field changes. `initial` is the text it opened with. */
export function editYearText(s: BreedFormState, text: string, initial: string): BreedFormState {
  return { ...s, yearText: text, yearEdited: s.yearEdited || text.trim() !== initial.trim() };
}

/** What Save would store for the rate: the existing breed's own value until edited, else the parsed text (null if invalid). */
export function breedStoredRate(s: BreedFormState, existing: { averageProduction: number } | null): number | null {
  if (!existing) return null;
  if (!s.yearEdited) return existing.averageProduction;
  const parsed = parseEggsPerYear(s.yearText);
  return parsed.ok ? parsed.perDay : null;
}

const COUNT = /^\d{1,3}$/;

export function breedSubmission(
  s: BreedFormState,
  existing: FlockBreed | null,
  flockId: string,
  uploaded: string | null,
):
  | { ok: true; input: BreedCreateInput | BreedUpdateInput }
  | { ok: false; error: "breed" | "count" | "rate" | "long" } {
  if (s.breed.trim() === "") return { ok: false, error: "breed" };
  const countText = s.countText.trim();
  if (!COUNT.test(countText)) return { ok: false, error: "count" };

  let averageProduction: number;
  if (existing && !s.yearEdited) {
    averageProduction = existing.averageProduction;
  } else {
    const parsed = parseEggsPerYear(s.yearText);
    if (!parsed.ok) return { ok: false, error: "rate" };
    averageProduction = parsed.perDay;
  }

  if ([s.name, s.breed, s.description].some((t) => t.trim().length > FLOCK_TEXT_MAX)) {
    return { ok: false, error: "long" };
  }

  const draft = { name: s.name, breed: s.breed, description: s.description, count: Number(countText), averageProduction };
  if (existing) {
    const input = breedSavePayload(draft, existing, flockId);
    return { ok: true, input: uploaded === null ? input : { ...input, imageUrl: uploaded } };
  }
  const input = breedSavePayload(draft, null, flockId);
  return { ok: true, input: uploaded === null ? input : { ...input, imageUrl: uploaded } };
}
