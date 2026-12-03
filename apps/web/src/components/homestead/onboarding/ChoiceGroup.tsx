"use client";

import { FIELD_LABEL } from "../flock/fields";
import { COLOR_TRANSITION } from "../../shell/NavPill";

/** `FOCUS_RING`'s outline, drawn on the chip when its (visually hidden) radio has keyboard focus. */
const PEER_FOCUS_RING =
  "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-hs-primary";

/** Single choice as chips: native radios (arrow keys move between them), each drawn as a pill. */
export function ChoiceGroup<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange(v: T): void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className={`mb-2 ${FIELD_LABEL}`}>{legend}</legend>
      <div className="flex min-w-0 flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} className="inline-flex max-w-full">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
              className="peer sr-only"
            />
            <span
              title={o.label}
              className={`inline-flex min-h-11 min-w-11 max-w-full cursor-pointer items-center justify-center rounded-full border border-hs-border bg-hs-surface px-4 text-sm font-semibold text-hs-primary peer-checked:border-transparent peer-checked:bg-hs-hero peer-checked:text-hs-hero-text ${PEER_FOCUS_RING} ${COLOR_TRANSITION}`}
            >
              <span className="min-w-0 truncate">{o.label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
