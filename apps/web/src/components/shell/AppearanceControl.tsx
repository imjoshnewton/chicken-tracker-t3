"use client";

import { parseAppearance, type Appearance } from "@flocknerd/shared";
import { useId } from "react";
import { useAppearance } from "./AppearanceProvider";

const OPTIONS: { value: Appearance; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function AppearanceControl() {
  const { appearance, setAppearance } = useAppearance();
  const name = useId();

  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold text-hs-text">Appearance</legend>
      <div className="flex w-full min-w-0 rounded-full border border-hs-border bg-hs-surface p-1">
        {OPTIONS.map((option) => (
          <label key={option.value} className="relative flex min-w-0 flex-1 cursor-pointer">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={appearance === option.value}
              onChange={(e) => setAppearance(parseAppearance(e.target.value))}
              className="peer sr-only"
            />
            <span className="flex min-h-11 w-full min-w-0 items-center justify-center rounded-full px-4 text-sm font-medium text-hs-text-accent peer-checked:bg-hs-hero peer-checked:font-semibold peer-checked:text-hs-hero-text peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-hs-primary motion-safe:transition-colors motion-safe:duration-150">
              <span className="truncate">{option.label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
