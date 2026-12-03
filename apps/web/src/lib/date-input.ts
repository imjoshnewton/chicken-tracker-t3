import { z } from "zod";
import { format } from "date-fns";
import { isDateOnly } from "@flocknerd/shared";

/** A calendar day as `YYYY-MM-DD`, or a full Date (legacy web clients). */
export const dateInput = z.union([
  z.date(),
  z.string().refine(isDateOnly, "Expected YYYY-MM-DD"),
]);

/** Date-only strings pass through unchanged; Dates keep the legacy format. */
export const toDbDate = (value: Date | string): string =>
  typeof value === "string" ? value : format(value, "yyyy-MM-dd HH:mm:ss.SSS");

/** `YYYY-MM-DD HH:mm:ss.SSS` in UTC. */
export const utcTimestamp = (now: Date): string =>
  now.toISOString().replace("T", " ").replace("Z", "");
