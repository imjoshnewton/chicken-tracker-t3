"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ONBOARDING_MAX_GROUPS,
  blankGroupForm,
  groupFormsFrom,
  groupFormsTotals,
  groupsSubmission,
  type GroupField,
  type GroupForm,
} from "@flocknerd/shared";
import { saveBreedGroupSetup } from "../../../actions/onboarding.actions";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { ARIA_DISABLED } from "../ui/Buttons";
import { FIELD_HINT } from "../flock/fields";
import { useToday } from "../ui/useToday";
import { GroupCard, editClears, groupErrorField, groupFieldId } from "./GroupCard";
import { OnboardingFrame } from "./OnboardingFrame";
import { STEP_SAVE_FAILED, useStepSubmitter, type StepProps } from "./useStepSubmitter";

type FlockBreedRow = {
  id: string;
  name: string | null;
  breed: string | null;
  description: string | null;
  count: number;
  averageProduction: number;
  deleted?: boolean | null;
};

/** Step 3: one card per breed group (up to 8), with live Birds and Daily target totals. */
export function BreedGroupsStep({
  context,
  onBack,
  onDone,
  flockName,
  flockBreeds,
}: StepProps & { flockName: string | null; flockBreeds: FlockBreedRow[] | null }) {
  const id = useId();
  const step = useStepSubmitter(onBack);
  // Keys come from a counter (not random), so the server's first render matches the client's.
  const [initial] = useState(() => {
    let n = 0;
    const forms = groupFormsFrom(context.breedGroups, flockBreeds, () => String(++n));
    return { forms, used: n };
  });
  const keyCounter = useRef(initial.used);
  const [forms, setForms] = useState<GroupForm[]>(initial.forms);
  const [errors, setErrors] = useState<Record<string, GroupField>>({});
  const [error, setError] = useState<string | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const focusBreedOf = useRef<string | null>(null);

  // A card just added: its Breed field takes focus once it has rendered.
  useEffect(() => {
    const key = focusBreedOf.current;
    if (key === null) return;
    focusBreedOf.current = null;
    document.getElementById(groupFieldId(key, "breed"))?.focus();
  }, [forms]);

  const atMax = forms.length >= ONBOARDING_MAX_GROUPS;
  const addHintId = `${id}-add-hint`;
  // Null until the browser's day is known.
  const today = useToday();
  const totals = today === null ? null : groupFormsTotals(forms, today).items;

  function change(next: GroupForm) {
    setForms((fs) => fs.map((f) => (f.key === next.key ? next : f)));
    const current = errors[next.key];
    const before = forms.find((f) => f.key === next.key);
    if (current && before && editClears(before, next, current)) {
      setErrors((es) => {
        const { [next.key]: _cleared, ...rest } = es;
        return rest;
      });
    }
    setError(null);
  }

  function add() {
    if (step.locked || atMax) return;
    keyCounter.current += 1;
    const form = blankGroupForm(String(keyCounter.current));
    focusBreedOf.current = form.key;
    setForms((fs) => [...fs, form]);
    setError(null);
  }

  function remove(key: string) {
    if (step.locked || forms.length <= 1) return;
    setForms((fs) => fs.filter((f) => f.key !== key));
    setErrors((es) => {
      const { [key]: _removed, ...rest } = es;
      return rest;
    });
    setError(null);
    addRef.current?.focus();
  }

  function onContinue() {
    if (step.locked) return;
    const result = groupsSubmission(forms);
    if (!result.ok) {
      setError(null);
      const next: Record<string, GroupField> = {};
      for (const e of result.errors) next[e.key] = e.field;
      setErrors(next);
      const first = result.errors[0];
      const form = first ? forms.find((f) => f.key === first.key) : undefined;
      if (first && form) document.getElementById(groupFieldId(form.key, groupErrorField(form, first.field)))?.focus();
      return;
    }
    setErrors({});
    setError(null);
    const groups = result.groups;
    step.submit(
      async () => ((await saveBreedGroupSetup({ groups })).success ? { ok: true } : { ok: false }),
      onDone,
      () => setError(STEP_SAVE_FAILED),
    );
  }

  return (
    <OnboardingFrame
      step={3}
      flockName={flockName}
      totals={totals}
      onBack={step.back}
      onContinue={onContinue}
      busy={step.locked}
      error={error}
      errorId={`${id}-error`}
    >
      {forms.map((form, i) => (
        <GroupCard
          key={form.key}
          form={form}
          index={i}
          onChange={change}
          onRemove={forms.length > 1 ? () => remove(form.key) : null}
          error={errors[form.key] ?? null}
          busy={step.locked}
        />
      ))}

      <button
        ref={addRef}
        type="button"
        onClick={add}
        aria-disabled={atMax || step.locked || undefined}
        aria-describedby={atMax ? addHintId : undefined}
        className={`min-h-[3.25rem] w-full min-w-0 rounded-[20px] border-2 border-dashed border-hs-sage px-4 text-[0.9375rem] font-semibold text-hs-primary ${ARIA_DISABLED} ${FOCUS_RING} ${COLOR_TRANSITION}`}
      >
        Add another breed
      </button>
      {atMax ? (
        <p id={addHintId} className={FIELD_HINT}>
          Up to {ONBOARDING_MAX_GROUPS} breeds during setup. Add more later on the Flock page.
        </p>
      ) : null}
    </OnboardingFrame>
  );
}
