import { createElement, type ReactNode } from "react";
import { FOCUS_RING } from "../../shell/NavPill";

/** A form label, 13 px accent. */
export const FIELD_LABEL = "min-w-0 text-[0.8125rem] font-semibold text-hs-text-accent";

/** The text field's look, without its height and width. */
const FIELD_BOX = `min-w-0 rounded-[14px] border border-hs-border bg-hs-surface px-3.5 text-base text-hs-text placeholder:text-hs-text-muted ${FOCUS_RING}`;

/** A text field. */
export const TEXT_INPUT = `min-h-12 w-full ${FIELD_BOX}`;

/** A multi-line field: the text field's look at a taller minimum. */
export const TEXT_AREA = `min-h-24 w-full py-3 ${FIELD_BOX}`;

/** A narrow number field (a count): the text field's look at 6 rem, with tabular figures. */
export const NARROW_INPUT = `min-h-12 w-24 tabular-nums ${FIELD_BOX}`;

/** A native date/time input shown as the muted pill. */
export const DATE_PILL = `min-h-11 min-w-0 rounded-full bg-hs-surface-muted px-3 text-sm font-semibold tabular-nums text-hs-primary ${FOCUS_RING}`;

/** A hint under a field, 13 px muted. */
export const FIELD_HINT = "min-w-0 text-[0.8125rem] text-hs-text-muted";

/** An error under a field, or under the form when a save fails. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return createElement("p", { id, role: "alert", className: "min-w-0 text-sm font-medium text-hs-warm-text" }, children);
}
