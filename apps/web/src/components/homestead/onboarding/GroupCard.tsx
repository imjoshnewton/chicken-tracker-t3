"use client";

import type { ReactNode } from "react";
import {
  ONBOARDING_DESCRIPTION_MAX,
  ONBOARDING_NAME_MAX,
  editGroupYear,
  eggsPerYearLabel,
  parseEggsPerYear,
  type GroupField,
  type GroupForm,
} from "@flocknerd/shared";
import { OutlineButton } from "../ui/Buttons";
import { FieldError, FIELD_HINT, FIELD_LABEL, TEXT_INPUT } from "../flock/fields";

export const GROUP_MESSAGES: Record<GroupField, string> = {
  breed: "Enter the breed.",
  count: "Enter a whole number of hens, 1 or more.",
  rate: "Enter eggs per year, like 280 or 250–300.",
  long: `Keep the breed and name under ${ONBOARDING_NAME_MAX} characters and the description under ${ONBOARDING_DESCRIPTION_MAX}.`,
};

type InputKey = "breed" | "name" | "count" | "rate" | "description";

/** The card's fields that are over their limit, in card order (the "long" error goes under the first). */
export function longGroupFields(f: GroupForm): InputKey[] {
  const out: InputKey[] = [];
  if (f.breed.trim().length > ONBOARDING_NAME_MAX) out.push("breed");
  if (f.name.trim().length > ONBOARDING_NAME_MAX) out.push("name");
  if (f.description.trim().length > ONBOARDING_DESCRIPTION_MAX) out.push("description");
  return out;
}

/** The field a card's error points at (and that takes focus after a failed Continue). */
export function groupErrorField(f: GroupForm, error: GroupField): InputKey {
  if (error === "long") return longGroupFields(f)[0] ?? "breed";
  return error;
}

type IdPart = InputKey | "error" | "name-hint" | "rate-hint" | "rate-stored" | "description-hint";

export const groupFieldId = (key: string, part: IdPart) => `group-${key}-${part}`;

/** Whether the edit from `before` to `after` touched a field that can fix `error`, so the card's error clears. */
export function editClears(before: GroupForm, after: GroupForm, error: GroupField): boolean {
  switch (error) {
    case "breed":
      return before.breed !== after.breed;
    case "long":
      return before.breed !== after.breed || before.name !== after.name || before.description !== after.description;
    case "count":
      return before.countText !== after.countText;
    case "rate":
      return before.yearText !== after.yearText;
  }
}

/** `TEXT_INPUT` at the narrow Hens width. */
const COUNT_INPUT = `${TEXT_INPUT.replace("w-full", "w-24")} tabular-nums`;

/** One breed group: Breed, an optional Group name, Hens, Typical eggs per year and an optional Description. */
export function GroupCard({
  form,
  index,
  onChange,
  onRemove,
  error,
  busy = false,
}: {
  form: GroupForm;
  index: number;
  onChange(f: GroupForm): void;
  onRemove: (() => void) | null;
  error: GroupField | null;
  /** The step is saving: Remove shows its unavailable look (the parent ignores it meanwhile). */
  busy?: boolean;
}) {
  const id = (part: IdPart) => groupFieldId(form.key, part);
  const errorId = id("error");
  const longFields = error === "long" ? longGroupFields(form) : [];
  const target = error ? groupErrorField(form, error) : null;

  const invalid = (k: InputKey) => (error === "long" ? longFields.includes(k) || target === k : target === k);
  const describe = (k: InputKey, ...hints: (string | null)[]) => {
    const ids = [...hints, invalid(k) ? errorId : null].filter(Boolean).join(" ");
    return { "aria-invalid": invalid(k) || undefined, "aria-describedby": ids || undefined } as const;
  };
  const errorUnder = (k: InputKey) =>
    error && target === k ? <FieldError id={errorId}>{GROUP_MESSAGES[error]}</FieldError> : null;

  const set = (k: Exclude<InputKey, "rate">, value: string) => {
    const patch = k === "count" ? { countText: value } : { [k]: value };
    onChange({ ...form, ...patch });
  };

  // What Continue would store, for a group that already has a stored rate.
  let stored: number | null = null;
  if (form.storedPerDay !== null) {
    if (!form.yearEdited) stored = form.storedPerDay;
    else {
      const parsed = parseEggsPerYear(form.yearText);
      stored = parsed.ok ? parsed.perDay : null;
    }
  }
  const storedId = form.storedPerDay !== null && stored !== null ? id("rate-stored") : null;
  const breedLabel = form.breed.trim() || "this breed";

  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-[20px] border border-hs-border bg-hs-surface p-4">
      <legend className="sr-only">Breed {index + 1}</legend>

      <Field label="Breed" htmlId={id("breed")}>
        <input
          id={id("breed")}
          autoComplete="off"
          required
          value={form.breed}
          onChange={(e) => set("breed", e.target.value)}
          {...describe("breed")}
          className={TEXT_INPUT}
        />
        {errorUnder("breed")}
      </Field>

      <Field label="Group name" htmlId={id("name")}>
        <input
          id={id("name")}
          autoComplete="off"
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          {...describe("name", id("name-hint"))}
          className={TEXT_INPUT}
        />
        <p id={id("name-hint")} className={FIELD_HINT}>
          Optional. Leave blank to use the breed.
        </p>
        {errorUnder("name")}
      </Field>

      <Field label="Hens" htmlId={id("count")}>
        <input
          id={id("count")}
          inputMode="numeric"
          autoComplete="off"
          required
          value={form.countText}
          onChange={(e) => set("count", e.target.value)}
          {...describe("count")}
          className={COUNT_INPUT}
        />
        {errorUnder("count")}
      </Field>

      <Field label="Typical eggs per year" htmlId={id("rate")}>
        <input
          id={id("rate")}
          autoComplete="off"
          required
          placeholder="e.g. 250–300"
          value={form.yearText}
          onChange={(e) => onChange(editGroupYear(form, e.target.value))}
          {...describe("rate", id("rate-hint"), storedId)}
          className={`${TEXT_INPUT} tabular-nums`}
        />
        <p id={id("rate-hint")} className={FIELD_HINT}>
          A number or a range
        </p>
        {form.storedPerDay !== null ? (
          <p id={id("rate-stored")} className={`${FIELD_HINT} tabular-nums`}>
            {stored === null ? "" : `Stored as ${eggsPerYearLabel(stored)}`}
          </p>
        ) : null}
        {errorUnder("rate")}
      </Field>

      <Field label="Description" htmlId={id("description")}>
        <input
          id={id("description")}
          autoComplete="off"
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
          {...describe("description", id("description-hint"))}
          className={TEXT_INPUT}
        />
        <p id={id("description-hint")} className={FIELD_HINT}>
          Optional
        </p>
        {errorUnder("description")}
      </Field>

      {onRemove ? (
        <OutlineButton
          tone="warm"
          onClick={onRemove}
          aria-label={`Remove ${breedLabel}`}
          aria-disabled={busy || undefined}
          className="self-end"
        >
          Remove
        </OutlineButton>
      ) : null}
    </fieldset>
  );
}

function Field({ label, htmlId, children }: { label: string; htmlId: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlId} className={FIELD_LABEL}>
        {label}
      </label>
      {children}
    </div>
  );
}
