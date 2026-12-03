"use client";

import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { ARIA_DISABLED } from "./Buttons";

/** A segmented control: one pressed button at a time inside a labelled group. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  fill = false,
  locked = false,
}: {
  label: string;
  /** Each button's name is its visible label. */
  options: { value: T; label: string }[];
  value: T;
  onChange(value: T): void;
  /** Stretch across the container, items sharing the width. */
  fill?: boolean;
  /** Can't change for now (aria-disabled, so a focused button keeps focus); clicks are ignored. */
  locked?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`${fill ? "flex w-full" : "inline-flex max-w-full"} min-w-0 flex-wrap rounded-full border border-hs-border bg-hs-surface p-[3px]`}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            aria-disabled={locked || undefined}
            onClick={() => {
              if (!locked) onChange(o.value);
            }}
            className={`${fill ? "flex-1" : ""} min-h-11 min-w-0 rounded-full px-4 text-[0.8125rem] font-semibold ${
              active ? "bg-hs-hero text-hs-hero-text" : "text-hs-text-accent"
            } ${ARIA_DISABLED} ${FOCUS_RING} ${COLOR_TRANSITION}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
