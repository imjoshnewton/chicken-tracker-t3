import { z } from "zod";
import { format } from "date-fns";
import { isDateOnly, isMonthString, monthOfDateOnly } from "@flocknerd/shared";

export { utcTimestamp } from "@flocknerd/shared";

/** A calendar day as `YYYY-MM-DD`, or a full Date (legacy web clients). */
export const dateInput = z.union([
  z.date(),
  z.string().refine(isDateOnly, "Expected YYYY-MM-DD"),
]);

/** A calendar day as `YYYY-MM-DD` only: no Date, no time. */
export const dateOnlyInput = z.string().refine(isDateOnly, "Expected YYYY-MM-DD");

/** Date-only strings pass through unchanged; Dates keep the legacy format. */
export const toDbDate = (value: Date | string): string =>
  typeof value === "string" ? value : format(value, "yyyy-MM-dd HH:mm:ss.SSS");

/** A flock plus a half-open `[from, to)` range of calendar days. */
export const dateRangeInput = z
  .object({
    flockId: z.string(),
    from: z.string().refine(isDateOnly),
    to: z.string().refine(isDateOnly),
  })
  .refine((v) => v.from < v.to);

/** A flock, a `YYYY-MM` month (never after the client's current month) and the client's today. */
export const monthSummaryInput = z
  .object({
    flockId: z.string(),
    month: z.string().refine(isMonthString),
    today: z.string().refine(isDateOnly),
  })
  // Object refines run even when a field failed, so guard `today` before deriving its month.
  .refine((v) => isDateOnly(v.today) && v.month <= monthOfDateOnly(v.today));
