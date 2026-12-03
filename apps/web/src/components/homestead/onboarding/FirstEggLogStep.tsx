"use client";

import { useId, useRef, useState } from "react";
import { eggLogFormFrom, eggLogSubmission, onboardingTotals, type EggLogForm } from "@flocknerd/shared";
import { saveOptionalEggLog } from "../../../actions/onboarding.actions";
import { StateCard } from "../ui/StateCard";
import { useToday } from "../ui/useToday";
import { FieldError, FIELD_HINT, FIELD_LABEL, TEXT_INPUT } from "../flock/fields";
import { ChoiceGroup } from "./ChoiceGroup";
import { OnboardingFrame } from "./OnboardingFrame";
import { STEP_SAVE_FAILED, useStepSubmitter, type StepProps } from "./useStepSubmitter";

type BreedRow = {
  id: string;
  name: string | null;
  breed: string | null;
  count: number;
  averageProduction: number;
  deleted?: boolean | null;
};

type ErrorKey = "date" | "future" | "count" | "long";

const MESSAGES: Record<ErrorKey, string> = {
  date: "Choose the day you collected them.",
  future: "Pick today or an earlier day.",
  count: "Enter how many eggs, 1 or more.",
  long: "Keep notes under 500 characters.",
};

const MODE_OPTIONS = [
  { value: "skip", label: "Skip for now" },
  { value: "log", label: "Log eggs" },
] as const;

/** `TEXT_INPUT` at the narrow count width. */
const COUNT_INPUT = `${TEXT_INPUT.replace("w-full", "w-24")} tabular-nums`;
/** `TEXT_INPUT`'s look at a taller minimum, for the multi-line notes. */
const TEXT_AREA = `${TEXT_INPUT.replace("min-h-12", "min-h-24")} py-3`;

/** Step 4: an optional first egg log (skip, or a day, a count, a breed and notes). */
export function FirstEggLogStep({
  context,
  onBack,
  onDone,
  flockName,
  breeds,
}: StepProps & { flockName: string | null; breeds: BreedRow[] }) {
  const id = useId();
  const step = useStepSubmitter(onBack);
  // Null on the server and in the hydration render: the form waits for the browser's day.
  const today = useToday();
  const live = breeds.filter((b) => !b.deleted);
  const breedIds = live.map((b) => b.id);
  const [form, setForm] = useState<EggLogForm | null>(null);
  const [fieldError, setFieldError] = useState<ErrorKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const countRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  // Initialised once, when the day is known (a state update during render, before anything is painted).
  if (form === null && today !== null) {
    const initial = eggLogFormFrom(context.firstEggLog, today);
    setForm(breedIds.includes(initial.breedId) ? initial : { ...initial, breedId: "" });
  }

  const totals = onboardingTotals(live).items;
  const breedOptions = [
    { value: "", label: "All breeds" },
    ...live.map((b) => ({ value: b.id, label: b.name || b.breed || "Unnamed breed" })),
  ];

  const dateId = `${id}-date`;
  const countId = `${id}-count`;
  const notesId = `${id}-notes`;
  const notesHintId = `${id}-notes-hint`;
  const fieldErrorId = `${id}-field-error`;
  const dateInvalid = fieldError === "date" || fieldError === "future";

  function change(patch: Partial<EggLogForm>) {
    setForm((f) => (f ? { ...f, ...patch } : f));
    setFieldError(null);
    setError(null);
  }

  function onContinue() {
    if (step.locked || form === null || today === null) return;
    const result = eggLogSubmission(form, today, breedIds);
    if (!result.ok) {
      setError(null);
      setFieldError(result.error);
      const ref = result.error === "count" ? countRef : result.error === "long" ? notesRef : dateRef;
      ref.current?.focus();
      return;
    }
    setFieldError(null);
    setError(null);
    const input = result.input;
    step.submit(
      async () => ((await saveOptionalEggLog(input)).success ? { ok: true } : { ok: false }),
      onDone,
      () => setError(STEP_SAVE_FAILED),
    );
  }

  const errorText = (...keys: ErrorKey[]) =>
    fieldError && keys.includes(fieldError) ? (
      <FieldError id={fieldErrorId}>{MESSAGES[fieldError]}</FieldError>
    ) : null;

  return (
    <OnboardingFrame
      step={4}
      flockName={flockName}
      totals={totals}
      onBack={step.back}
      onContinue={onContinue}
      busy={step.locked || form === null}
      error={error}
      errorId={`${id}-error`}
    >
      {form === null || today === null ? (
        <StateCard message="Loading…" busy />
      ) : (
        <>
          <ChoiceGroup
            legend="Your first eggs"
            name={`${id}-mode`}
            options={MODE_OPTIONS}
            value={form.mode}
            onChange={(mode) => change({ mode })}
          />

          {form.mode === "log" ? (
            <>
              <div className="mt-2 flex min-w-0 flex-col gap-1.5">
                <label htmlFor={dateId} className={FIELD_LABEL}>
                  Day
                </label>
                <input
                  ref={dateRef}
                  id={dateId}
                  type="date"
                  required
                  max={today}
                  value={form.date}
                  onChange={(e) => change({ date: e.target.value })}
                  aria-invalid={dateInvalid || undefined}
                  aria-describedby={dateInvalid ? fieldErrorId : undefined}
                  className={`${TEXT_INPUT} tabular-nums`}
                />
                {errorText("date", "future")}
              </div>

              <div className="mt-2 flex min-w-0 flex-col gap-1.5">
                <label htmlFor={countId} className={FIELD_LABEL}>
                  Eggs
                </label>
                <input
                  ref={countRef}
                  id={countId}
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  value={form.countText}
                  onChange={(e) => change({ countText: e.target.value })}
                  aria-invalid={fieldError === "count" || undefined}
                  aria-describedby={fieldError === "count" ? fieldErrorId : undefined}
                  className={COUNT_INPUT}
                />
                {errorText("count")}
              </div>

              <div className="mt-2 min-w-0">
                <ChoiceGroup
                  legend="Breed"
                  name={`${id}-breed`}
                  options={breedOptions}
                  value={form.breedId}
                  onChange={(breedId) => change({ breedId })}
                />
              </div>

              <div className="mt-2 flex min-w-0 flex-col gap-1.5">
                <label htmlFor={notesId} className={FIELD_LABEL}>
                  Notes
                </label>
                <textarea
                  ref={notesRef}
                  id={notesId}
                  autoComplete="off"
                  value={form.notes}
                  onChange={(e) => change({ notes: e.target.value })}
                  aria-invalid={fieldError === "long" || undefined}
                  aria-describedby={fieldError === "long" ? `${notesHintId} ${fieldErrorId}` : notesHintId}
                  className={TEXT_AREA}
                />
                <p id={notesHintId} className={FIELD_HINT}>
                  Optional
                </p>
                {errorText("long")}
              </div>
            </>
          ) : null}
        </>
      )}
    </OnboardingFrame>
  );
}
