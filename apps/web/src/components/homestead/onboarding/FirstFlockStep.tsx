"use client";

import { useId, useRef, useState } from "react";
import { ONBOARDING_DESCRIPTION_MAX, ONBOARDING_NAME_MAX, flockStepSubmission } from "@flocknerd/shared";
import { saveFirstFlockSetup } from "../../../actions/onboarding.actions";
import { flockTypeChoices } from "../../../lib/screens/flock-forms";
import { FieldError, FIELD_HINT, FIELD_LABEL, TEXT_INPUT } from "../flock/fields";
import { ChoiceGroup } from "./ChoiceGroup";
import { OnboardingFrame } from "./OnboardingFrame";
import { STEP_SAVE_FAILED, useStepSubmitter, type StepProps } from "./useStepSubmitter";

const MESSAGES = {
  name: "Name your flock.",
  long: `Keep the name under ${ONBOARDING_NAME_MAX} characters and the description under ${ONBOARDING_DESCRIPTION_MAX}.`,
} as const;

/** `TEXT_INPUT`'s look at a taller minimum, for the multi-line description. */
const TEXT_AREA = `${TEXT_INPUT.replace("min-h-12", "min-h-24")} py-3`;

type FieldErrorKey = keyof typeof MESSAGES;

/** Step 2: the first flock's name, type and an optional description. */
export function FirstFlockStep({ context, onBack, onDone }: StepProps) {
  const id = useId();
  const step = useStepSubmitter(onBack);
  const stored = context.flock;
  // The server requires a type, so one is always chosen: the stored one, else Chickens.
  const storedType = stored?.type?.trim() || null;
  const [types] = useState(() => flockTypeChoices(storedType));
  const [name, setName] = useState(() => stored?.name ?? "");
  const [type, setType] = useState(() => storedType ?? "chickens");
  const [description, setDescription] = useState(() => stored?.description ?? "");
  const [fieldError, setFieldError] = useState<FieldErrorKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const nameId = `${id}-name`;
  const descriptionId = `${id}-description`;
  const descriptionHintId = `${id}-description-hint`;
  const fieldErrorId = `${id}-field-error`;

  const nameLong = name.trim().length > ONBOARDING_NAME_MAX;
  const descriptionLong = description.trim().length > ONBOARDING_DESCRIPTION_MAX;
  const nameInvalid = fieldError === "name" || (fieldError === "long" && nameLong);
  const descriptionInvalid = fieldError === "long" && descriptionLong;
  // One message (it names both limits), under the first field that's too long; both fields point at it.
  const errorUnderName = nameInvalid;
  const errorUnderDescription = fieldError === "long" && !nameInvalid;

  const clear = () => {
    setFieldError(null);
    setError(null);
  };

  function onContinue() {
    if (step.locked) return;
    const result = flockStepSubmission({ name, description, type });
    if (!result.ok) {
      setError(null);
      setFieldError(result.error);
      (result.error === "long" && !nameLong ? descriptionRef : nameRef).current?.focus();
      return;
    }
    clear();
    step.submit(
      async () => ((await saveFirstFlockSetup(result.input)).success ? { ok: true } : { ok: false }),
      onDone,
      () => setError(STEP_SAVE_FAILED),
    );
  }

  const fieldErrorText = fieldError ? <FieldError id={fieldErrorId}>{MESSAGES[fieldError]}</FieldError> : null;

  return (
    <OnboardingFrame
      step={2}
      flockName={null}
      totals={null}
      onBack={step.back}
      onContinue={onContinue}
      busy={step.locked}
      error={error}
      errorId={`${id}-error`}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={nameId} className={FIELD_LABEL}>
          Name
        </label>
        <input
          ref={nameRef}
          id={nameId}
          autoComplete="off"
          required
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            clear();
          }}
          aria-invalid={nameInvalid || undefined}
          aria-describedby={nameInvalid ? fieldErrorId : undefined}
          className={TEXT_INPUT}
        />
        {errorUnderName ? fieldErrorText : null}
      </div>

      <div className="mt-2 min-w-0">
        <ChoiceGroup
          legend="Type"
          name={`${id}-type`}
          options={types}
          value={type}
          onChange={(v) => {
            setType(v);
            clear();
          }}
        />
      </div>

      <div className="mt-2 flex min-w-0 flex-col gap-1.5">
        <label htmlFor={descriptionId} className={FIELD_LABEL}>
          Description
        </label>
        <textarea
          ref={descriptionRef}
          id={descriptionId}
          autoComplete="off"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            clear();
          }}
          aria-invalid={descriptionInvalid || undefined}
          aria-describedby={descriptionInvalid ? `${descriptionHintId} ${fieldErrorId}` : descriptionHintId}
          className={TEXT_AREA}
        />
        <p id={descriptionHintId} className={FIELD_HINT}>
          Optional
        </p>
        {errorUnderDescription ? fieldErrorText : null}
      </div>
    </OnboardingFrame>
  );
}
