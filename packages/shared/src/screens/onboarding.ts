import { flockTypeOptions } from "../constants";
import { compareDateOnly, formatDateOnly, isDateOnly, type DateOnly } from "../date-only";
import { EGG_COUNT_MAX } from "../limits";
import { DEFAULT_LATITUDE, seasonalTarget } from "../season";
import { formatEggsPerYear, parseEggsPerYear } from "./laying-rate";
import { NO_VALUE, formatTarget } from "./money";

export const ONBOARDING_STEP_COUNT = 5;
export const ONBOARDING_MAX_GROUPS = 8;

/** The server's limits (`firstFlockSchema`, `breedGroupSchema`): names 120, descriptions and notes 500, flock type 80. */
export const ONBOARDING_NAME_MAX = 120;
export const ONBOARDING_DESCRIPTION_MAX = 500;
export const ONBOARDING_TYPE_MAX = 80;
const NAME_MAX = ONBOARDING_NAME_MAX;
const DESCRIPTION_MAX = ONBOARDING_DESCRIPTION_MAX;
const COUNT = /^\d{1,3}$/;

/** A whole step from 1 to 5: fractions truncate, and a non-finite step (`Number("abc")`) is 1. */
export function clampOnboardingStep(step: number): number {
  if (!Number.isFinite(step)) return 1;
  return Math.min(ONBOARDING_STEP_COUNT, Math.max(1, Math.trunc(step)));
}
const clampStep = clampOnboardingStep;

export function onboardingProgress(step: number): {
  step: number;
  total: 5;
  label: string;
  accessibleLabel: string;
  segments: boolean[];
} {
  const s = clampStep(step);
  return {
    step: s,
    total: ONBOARDING_STEP_COUNT,
    label: `${s} of ${ONBOARDING_STEP_COUNT}`,
    accessibleLabel: `Step ${s} of ${ONBOARDING_STEP_COUNT}`,
    segments: Array.from({ length: ONBOARDING_STEP_COUNT }, (_, i) => i < s),
  };
}

export type OnboardingStepCopy = {
  title: string;
  explanation: string;
  footnote: string | null;
  continueLabel: string;
};

export function onboardingStepCopy(step: number, flockName: string | null): OnboardingStepCopy {
  switch (clampStep(step)) {
    case 1:
      return {
        title: "Welcome to FlockNerd",
        explanation: "Two quick questions, then we'll set up your first flock.",
        footnote: "You can change all of this later.",
        continueLabel: "Continue",
      };
    case 2:
      return {
        title: "Name your first flock",
        explanation: "Your egg logs, breeds and chores live in a flock. You can rename it any time.",
        footnote: null,
        continueLabel: "Continue",
      };
    case 3: {
      const name = flockName?.trim();
      return {
        title: name ? `Who's in ${name}?` : "Who's in your flock?",
        explanation: "Add each breed and how many birds you keep. We use this to set a fair daily egg target.",
        footnote: "You can change breeds any time on the Flock page.",
        continueLabel: "Continue",
      };
    }
    case 4:
      return {
        title: "Log your first eggs",
        explanation: "Optional. If you've collected eggs, log them now, or skip and start on Today.",
        footnote: "You can log past days any time from Today.",
        continueLabel: "Continue",
      };
    default:
      return {
        title: "You're all set",
        explanation: "Here's what's ready. Next you'll land on Today, where you log each day's eggs.",
        footnote: null,
        continueLabel: "Go to Today",
      };
  }
}

export const SETUP_INTENT_OPTIONS = [
  { value: "starting_fresh", label: "Starting fresh" },
  { value: "migrating_existing_records", label: "Bringing records from elsewhere" },
  { value: "backfilling_recent_activity", label: "Catching up on recent weeks" },
] as const satisfies readonly { value: string; label: string }[];

export const PRIMARY_GOAL_OPTIONS = [
  { value: "egg_tracking", label: "Tracking eggs" },
  { value: "flock_organization", label: "Organizing my flock" },
  { value: "routine_planning", label: "Planning chores" },
] as const satisfies readonly { value: string; label: string }[];

/**
 * Who sees onboarding: unfinished, and either no active flock, or a started onboarding whose own flock is the only
 * active one. A started user who owns any other active flock (or whose context names no flock) is established: the
 * old onboarding sent everyone without a completion into it, so many established users have a start time.
 */
export function needsOnboarding(
  u: { onboardingStartedAt?: string | Date | null; onboardingCompletedAt?: string | Date | null },
  flocks: { activeFlockIds: readonly string[]; onboardingFlockId: string | null | undefined },
): boolean {
  if (u.onboardingCompletedAt) return false;
  if (flocks.activeFlockIds.length === 0) return true;
  const own = flocks.onboardingFlockId;
  if (!u.onboardingStartedAt || !own) return false;
  return flocks.activeFlockIds.every((id) => id === own);
}

export type OnboardingBreed = { count: number; averageProduction: number; deleted?: boolean | null };

/** One running total; `highlight` marks the one shown in the action colour (Daily target). */
export type OnboardingTotalItem = { label: "Birds" | "Daily target"; value: string; highlight: boolean };

export type OnboardingTotals = {
  birds: number;
  target: number;
  items: OnboardingTotalItem[];
};

export function onboardingTotals(breeds: OnboardingBreed[], today: DateOnly): OnboardingTotals {
  const live = breeds.filter((b) => !b.deleted);
  const birds = live.reduce((sum, b) => sum + b.count, 0);
  const target = seasonalTarget(live, today, DEFAULT_LATITUDE);
  return {
    birds,
    target,
    items: [
      { label: "Birds", value: String(birds), highlight: false },
      { label: "Daily target", value: target === 0 ? NO_VALUE : formatTarget(target), highlight: true },
    ],
  };
}

export type GroupForm = {
  key: string;
  id: string | null;
  name: string;
  breed: string;
  description: string;
  countText: string;
  yearText: string;
  yearInitial: string;
  yearEdited: boolean;
  storedPerDay: number | null;
};

export function blankGroupForm(key: string): GroupForm {
  return {
    key,
    id: null,
    name: "",
    breed: "",
    description: "",
    countText: "",
    yearText: "",
    yearInitial: "",
    yearEdited: false,
    storedPerDay: null,
  };
}

function prefilledGroupForm(
  key: string,
  g: { id: string | null; name: string; breed: string; description: string; count: number; averageProduction: number },
): GroupForm {
  const year = formatEggsPerYear(g.averageProduction);
  return {
    key,
    id: g.id,
    name: g.name,
    breed: g.breed,
    description: g.description,
    countText: String(g.count),
    yearText: year,
    yearInitial: year,
    yearEdited: false,
    storedPerDay: g.averageProduction,
  };
}

export function groupFormsFrom(
  saved:
    | { id?: string; name: string; breed: string; description?: string; count: number; averageProduction: number }[]
    | undefined,
  flockBreeds:
    | {
        id: string;
        name: string | null;
        breed: string | null;
        description: string | null;
        count: number;
        averageProduction: number;
        deleted?: boolean | null;
      }[]
    | null,
  newKey: () => string,
): GroupForm[] {
  if (saved && saved.length > 0) {
    return saved.map((g) =>
      prefilledGroupForm(newKey(), {
        id: g.id ?? null,
        name: g.name,
        breed: g.breed,
        description: g.description ?? "",
        count: g.count,
        averageProduction: g.averageProduction,
      }),
    );
  }
  const live = (flockBreeds ?? []).filter((b) => !b.deleted);
  if (live.length > 0) {
    return live.map((b) =>
      prefilledGroupForm(newKey(), {
        id: b.id,
        name: b.name ?? "",
        breed: b.breed ?? "",
        description: b.description ?? "",
        count: b.count,
        averageProduction: b.averageProduction,
      }),
    );
  }
  return [blankGroupForm(newKey())];
}

/** Sets the year text; once it differs from the prefilled value the stored rate is no longer used, even if typed back. */
export function editGroupYear(f: GroupForm, text: string): GroupForm {
  return { ...f, yearText: text, yearEdited: f.yearEdited || text.trim() !== f.yearInitial.trim() };
}

function parseCount(text: string): number | null {
  const t = text.trim();
  if (!COUNT.test(t)) return null;
  const n = Number(t);
  return n >= 1 ? n : null;
}

function groupRate(f: GroupForm): number | null {
  if (f.storedPerDay !== null && !f.yearEdited) return f.storedPerDay;
  const r = parseEggsPerYear(f.yearText);
  return r.ok ? r.perDay : null;
}

/** A breed card's collapsed row: its title, the rate line and the bird count. */
export function groupRowView(f: GroupForm): { title: string; subtitle: string; count: number; countLabel: string } {
  const rate = groupRate(f);
  const count = parseCount(f.countText) ?? 0;
  return {
    title: f.name.trim() || f.breed.trim() || "New breed",
    subtitle: rate === null ? "Add eggs per year" : `≈ ${formatEggsPerYear(rate)} eggs a year each`,
    count,
    countLabel: plural(count, "hen", "hens"),
  };
}

/** The count text after a stepper press: an invalid count counts as 0, and the result stays within 1 to 999. */
export function stepGroupCount(f: GroupForm, delta: 1 | -1): string {
  const current = parseCount(f.countText) ?? 0;
  return String(Math.min(EGG_COUNT_MAX, Math.max(1, current + delta)));
}

export type GroupField = "breed" | "long" | "count" | "rate";

export type GroupSubmission = {
  id?: string;
  name: string;
  breed: string;
  description: string;
  count: number;
  averageProduction: number;
};

export function groupsSubmission(
  forms: GroupForm[],
): { ok: true; groups: GroupSubmission[] } | { ok: false; errors: { key: string; field: GroupField }[] } {
  if (forms.length === 0) return { ok: false, errors: [] };
  const groups: GroupSubmission[] = [];
  const errors: { key: string; field: GroupField }[] = [];
  for (const f of forms) {
    const breed = f.breed.trim();
    const name = f.name.trim();
    const description = f.description.trim();
    if (breed === "") {
      errors.push({ key: f.key, field: "breed" });
      continue;
    }
    if (name.length > NAME_MAX || breed.length > NAME_MAX || description.length > DESCRIPTION_MAX) {
      errors.push({ key: f.key, field: "long" });
      continue;
    }
    const count = parseCount(f.countText);
    if (count === null) {
      errors.push({ key: f.key, field: "count" });
      continue;
    }
    const averageProduction = groupRate(f);
    if (averageProduction === null) {
      errors.push({ key: f.key, field: "rate" });
      continue;
    }
    groups.push({
      ...(f.id !== null ? { id: f.id } : {}),
      name: name || breed,
      breed,
      description,
      count,
      averageProduction,
    });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, groups };
}

/** Live totals while typing: an invalid count counts no birds, an invalid rate no eggs. */
export function groupFormsTotals(forms: GroupForm[], today: DateOnly): OnboardingTotals {
  return onboardingTotals(
    forms.map((f) => ({ count: parseCount(f.countText) ?? 0, averageProduction: groupRate(f) ?? 0 })),
    today,
  );
}

export type EggLogForm = { mode: "skip" | "log"; date: string; countText: string; breedId: string; notes: string };

export function eggLogFormFrom(
  saved: { skipped?: boolean; date?: string; count?: number; breedId?: string; notes?: string } | undefined,
  today: DateOnly,
): EggLogForm {
  const date =
    saved?.date !== undefined && isDateOnly(saved.date) && compareDateOnly(saved.date, today) <= 0 ? saved.date : today;
  return {
    mode: saved?.skipped === false ? "log" : "skip",
    date,
    countText: saved?.count !== undefined ? String(saved.count) : "",
    breedId: saved?.breedId ?? "",
    notes: saved?.notes ?? "",
  };
}

export type EggLogInput =
  | { skipped: true }
  | { skipped: false; date: string; count: number; breedId?: string; notes: string };

export function eggLogSubmission(
  f: EggLogForm,
  today: DateOnly,
  breedIds: string[],
): { ok: true; input: EggLogInput } | { ok: false; error: "date" | "future" | "count" | "long" } {
  if (f.mode === "skip") return { ok: true, input: { skipped: true } };
  if (!isDateOnly(f.date)) return { ok: false, error: "date" };
  if (compareDateOnly(f.date, today) > 0) return { ok: false, error: "future" };
  const count = parseCount(f.countText);
  if (count === null) return { ok: false, error: "count" };
  const notes = f.notes.trim();
  if (notes.length > DESCRIPTION_MAX) return { ok: false, error: "long" };
  return {
    ok: true,
    input: {
      skipped: false,
      date: f.date,
      count,
      ...(breedIds.includes(f.breedId) ? { breedId: f.breedId } : {}),
      notes,
    },
  };
}

export function flockStepSubmission(f: {
  name: string;
  description: string;
  type: string;
}): { ok: true; input: { name: string; description: string; type: string } } | { ok: false; error: "name" | "long" } {
  const name = f.name.trim();
  const description = f.description.trim();
  if (name === "") return { ok: false, error: "name" };
  if (name.length > NAME_MAX || description.length > DESCRIPTION_MAX || f.type.trim().length > ONBOARDING_TYPE_MAX) {
    return { ok: false, error: "long" };
  }
  return { ok: true, input: { name, description, type: f.type } };
}

/** A summary row; `kind` is what callers branch on (the flock's name truncates), never the label. */
export type OnboardingSummaryRow = { value: string; detail: string | null } & (
  | { kind: "flock"; label: "Flock" }
  | { kind: "breeds"; label: "Breeds" }
  | { kind: "firstLog"; label: "First log" }
);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function onboardingSummary(x: {
  flock: { name: string; type: string | null } | null;
  breeds: (OnboardingBreed & { name: string | null; breed: string | null })[];
  firstEggLog: { skipped?: boolean; date?: string; count?: number } | undefined;
}): OnboardingSummaryRow[] {
  const type = x.flock?.type ?? null;
  const flockRow: OnboardingSummaryRow = x.flock
    ? {
        kind: "flock",
        label: "Flock",
        value: x.flock.name,
        detail: type ? (flockTypeOptions.find((o) => o.value === type)?.label ?? type) : null,
      }
    : { kind: "flock", label: "Flock", value: "Not set up", detail: null };

  const live = x.breeds.filter((b) => !b.deleted);
  const birds = live.reduce((sum, b) => sum + b.count, 0);
  const breedsRow: OnboardingSummaryRow =
    live.length > 0
      ? {
          kind: "breeds",
          label: "Breeds",
          value: `${plural(live.length, "breed", "breeds")} · ${plural(birds, "bird", "birds")}`,
          detail: live.map((b) => b.name || b.breed || "").join(", "),
        }
      : { kind: "breeds", label: "Breeds", value: "None yet", detail: null };

  const log = x.firstEggLog;
  let logRow: OnboardingSummaryRow;
  if (log && log.skipped !== true && typeof log.count === "number") {
    logRow = {
      kind: "firstLog",
      label: "First log",
      value: plural(log.count, "egg", "eggs"),
      detail: log.date !== undefined && isDateOnly(log.date) ? formatDateOnly(log.date, "EEE, MMM d") : null,
    };
  } else if (log?.skipped === true) {
    logRow = { kind: "firstLog", label: "First log", value: "Skipped", detail: null };
  } else {
    logRow = { kind: "firstLog", label: "First log", value: "Not added", detail: null };
  }

  return [flockRow, breedsRow, logRow];
}
