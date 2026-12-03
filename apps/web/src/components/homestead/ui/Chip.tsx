"use client";

import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";

/** A toggle chip (`aria-pressed`). */
export function Chip({ label, selected, onClick }: { label: string; selected: boolean; onClick(): void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      title={label}
      className={`min-h-11 min-w-0 max-w-full truncate rounded-full border px-4 text-sm font-semibold ${
        selected ? "border-transparent bg-hs-hero text-hs-hero-text" : "border-hs-border bg-hs-surface text-hs-primary"
      } ${FOCUS_RING} ${COLOR_TRANSITION}`}
    >
      {label}
    </button>
  );
}
