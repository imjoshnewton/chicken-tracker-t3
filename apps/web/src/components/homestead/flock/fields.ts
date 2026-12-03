import { createElement, type ReactNode } from "react";
import { FOCUS_RING } from "../../shell/NavPill";

/** A form label, 13 px accent. */
export const FIELD_LABEL = "min-w-0 text-[0.8125rem] font-semibold text-hs-text-accent";

/** A text field. */
export const TEXT_INPUT = `min-h-12 w-full min-w-0 rounded-[14px] border border-hs-border bg-hs-surface px-3.5 text-base text-hs-text placeholder:text-hs-text-muted ${FOCUS_RING}`;

/** A native date/time input shown as the muted pill. */
export const DATE_PILL = `min-h-11 min-w-0 rounded-full bg-hs-surface-muted px-3 text-sm font-semibold tabular-nums text-hs-primary ${FOCUS_RING}`;

/** A hint under a field, 13 px muted. */
export const FIELD_HINT = "min-w-0 text-[0.8125rem] text-hs-text-muted";

/** An error under a field, or under the form when a save fails. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return createElement("p", { id, role: "alert", className: "min-w-0 text-sm font-medium text-hs-warm-text" }, children);
}
