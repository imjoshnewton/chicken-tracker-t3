import { recurrenceOptions } from "../constants";
import { formatDateOnly, monthStartDateOnly, type DateOnly, type MonthString } from "../date-only";
import { seasonalTarget } from "../season";
import { flockBirds } from "../stats";
import { formatMoney, formatPerDay, formatTarget, NO_VALUE } from "./money";

/** The URL when it can be shown (a stored local file URI can't be), else null. */
export function displayableImage(url: string | null | undefined): string | null {
  return typeof url === "string" && /^https?:\/\//.test(url) ? url : null;
}

export function breedInitials(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
}

/** A `getFlock` breed; structurally the `breed` prop `BreedFormModal` takes for an edit. */
export type FlockBreed = {
  id: string;
  name: string | null;
  breed: string;
  description: string | null;
  count: number;
  averageProduction: number;
  imageUrl: string | null;
  deleted: boolean;
};

/** The breed `BreedFormModal` edits (a `FlockBreed` is assignable to it). */
export type BreedFormBreed = {
  id: string;
  name: string | null;
  breed: string;
  description: string | null;
  count: number;
  averageProduction: number;
  imageUrl: string | null;
};

export type BreedDraft = { name: string; breed: string; description: string; count: number; averageProduction: number };

/** The breed form's initial values: the breed's own, or an empty draft for a new breed. */
export function breedDraftFrom(
  breed: Pick<BreedFormBreed, "name" | "breed" | "description" | "count" | "averageProduction"> | undefined,
): BreedDraft {
  if (!breed) return { name: "", breed: "", description: "", count: 0, averageProduction: 0 };
  return {
    name: breed.name ?? "",
    breed: breed.breed,
    description: breed.description ?? "",
    count: breed.count,
    averageProduction: breed.averageProduction,
  };
}

export type BreedCreateInput = {
  name: string;
  breed: string;
  description: string;
  count: number;
  averageProduction: number;
  flockId: string;
};

export type BreedUpdateInput = {
  id: string;
  name: string | null;
  breed: string;
  description: string;
  count: number;
  averageProduction: number;
  imageUrl: string;
  flockId: string;
};

/**
 * The `createBreed` input for a new breed (no photo: the form can't pick one), or the `updateBreed` input for an
 * existing one, which sends its stored `imageUrl` back unchanged so a save never clears a photo.
 */
export function breedSavePayload(draft: BreedDraft, existing: null, flockId: string): BreedCreateInput;
export function breedSavePayload(
  draft: BreedDraft,
  existing: Pick<BreedFormBreed, "id" | "imageUrl">,
  flockId: string,
): BreedUpdateInput;
export function breedSavePayload(
  draft: BreedDraft,
  existing: Pick<BreedFormBreed, "id" | "imageUrl"> | null,
  flockId: string,
): BreedCreateInput | BreedUpdateInput;
export function breedSavePayload(
  draft: BreedDraft,
  existing: Pick<BreedFormBreed, "id" | "imageUrl"> | null,
  flockId: string,
): BreedCreateInput | BreedUpdateInput {
  const name = draft.name.trim();
  const fields = {
    breed: draft.breed.trim(),
    description: draft.description.trim(),
    count: draft.count,
    averageProduction: draft.averageProduction,
  };
  if (existing === null) return { name, ...fields, flockId };
  return { id: existing.id, name: name === "" ? null : name, ...fields, imageUrl: existing.imageUrl ?? "", flockId };
}

/** The `updateFlock` input: trimmed text, and the stored `imageUrl` unchanged (the screen can't pick a photo). */
export function flockSavePayload(
  draft: { name: string; description: string; type: string; zip: string },
  flock: { id: string; imageUrl: string | null },
): { id: string; name: string; description: string; type: string; imageUrl: string | null; zip: string } {
  return {
    id: flock.id,
    name: draft.name.trim(),
    description: draft.description.trim(),
    type: draft.type,
    imageUrl: flock.imageUrl,
    zip: draft.zip,
  };
}

export type FlockBreedRow = {
  id: string;
  label: string;
  initials: string;
  imageUrl: string | null;
  tone: "warm" | "primary" | "action";
  meta: string;
  accessibilityLabel: string;
  breed: FlockBreed;
};

const ROW_TONES = ["warm", "primary", "action"] as const;

export function flockBreedRows(
  breeds: FlockBreed[],
  rates: { breedId: string | null; total: number }[] | null,
  days: number,
): FlockBreedRow[] {
  const safeDays = days > 0 ? days : 1;
  return breeds
    .filter(b => !b.deleted)
    .map((b, i) => {
      const label = b.name && b.name.trim() !== "" ? b.name : b.breed;
      let meta = `${b.count} ${b.count === 1 ? "hen" : "hens"}`;
      if (rates !== null) {
        const eggs = rates.filter(r => r.breedId === b.id).reduce((sum, r) => sum + r.total, 0);
        meta += ` · ${formatPerDay(eggs / safeDays)} eggs a day`;
      }
      return {
        id: b.id,
        label,
        initials: breedInitials(label),
        imageUrl: displayableImage(b.imageUrl),
        tone: ROW_TONES[i % ROW_TONES.length]!,
        meta,
        accessibilityLabel: `${label}, ${meta}. Edit breed`,
        breed: b,
      };
    });
}

export function flockStripItems(
  breeds: FlockBreed[],
  today: DateOnly,
  latitude: number | null,
): { label: string; value: string; tone?: "action" }[] {
  const live = breeds.filter(b => !b.deleted);
  return [
    { label: "Birds", value: String(flockBirds(live)) },
    { label: "Breeds", value: String(live.length) },
    {
      label: "Today's target",
      value:
        live.length === 0 ? NO_VALUE : latitude === null ? "…" : formatTarget(seasonalTarget(live, today, latitude)),
      tone: "action",
    },
  ];
}

export type RecurringChore = { id: string; title: string; recurrenceLabel: string };

export function recurringChores(
  tasks: { id: string; title: string; recurrence: string | null; completed: boolean; dueDate: string | null }[],
): RecurringChore[] {
  return tasks
    .filter(t => t.recurrence && t.recurrence !== "never" && !t.completed)
    .sort((a, b) => {
      if (a.dueDate !== b.dueDate) {
        if (a.dueDate === null) return 1;
        if (b.dueDate === null) return -1;
        return a.dueDate < b.dueDate ? -1 : 1;
      }
      return a.title.localeCompare(b.title);
    })
    .map(t => {
      const raw = t.recurrence!;
      const known = recurrenceOptions.find(o => o.value === raw)?.label;
      return { id: t.id, title: t.title, recurrenceLabel: known ?? raw.charAt(0).toUpperCase() + raw.slice(1) };
    });
}

export function summaryLinkView(
  month: MonthString,
  totals: { totalEggs: number; totalSpent: number } | null,
): { title: string; meta: string | null; accessibilityLabel: string } {
  const title = `${formatDateOnly(monthStartDateOnly(month), "MMMM")} summary`;
  const meta =
    totals === null
      ? null
      : `${totals.totalEggs} ${totals.totalEggs === 1 ? "egg" : "eggs"} · ${formatMoney(totals.totalSpent, { whole: true })} spent`;
  return { title, meta, accessibilityLabel: meta === null ? title : `${title}, ${meta}` };
}
