import { addDaysDateOnly, formatDateOnly, type DateOnly } from "./date-only";
import { dailyTarget } from "./stats";

export const WINTER_FLOOR = 0.1;
export const FULL_LAY_HOURS = 14;
export const MIN_LAY_HOURS = 10;
export const DEFAULT_LATITUDE = 40;
export const SEASON_NOTE_BELOW = 0.75;

type BreedRate = { count: number; averageProduction: number };

function dayOfYear(date: DateOnly): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86_400_000);
}

/** Hours of daylight (CBM model), clamped to 0..24 at polar extremes. */
export function dayLengthHours(date: DateOnly, latitude: number): number {
  const doy = dayOfYear(date);
  const theta = 0.2163108 + 2 * Math.atan(0.9671396 * Math.tan(0.0086 * (doy - 186)));
  const phi = Math.asin(0.39795 * Math.cos(theta));
  const p = 0.8333; // sun's radius + refraction, degrees
  const lat = (latitude * Math.PI) / 180;
  const x =
    (Math.sin((p * Math.PI) / 180) + Math.sin(lat) * Math.sin(phi)) / (Math.cos(lat) * Math.cos(phi));
  return 24 - (24 / Math.PI) * Math.acos(Math.min(1, Math.max(-1, x)));
}

/** 1 at or above FULL_LAY_HOURS, WINTER_FLOOR at or below MIN_LAY_HOURS, linear between. */
export function layingFactor(hours: number): number {
  if (hours >= FULL_LAY_HOURS) return 1;
  if (hours <= MIN_LAY_HOURS) return WINTER_FLOOR;
  return (
    WINTER_FLOOR + ((1 - WINTER_FLOOR) * (hours - MIN_LAY_HOURS)) / (FULL_LAY_HOURS - MIN_LAY_HOURS)
  );
}

export function seasonalTarget(breeds: BreedRate[], date: DateOnly, latitude: number): number {
  return dailyTarget(breeds) * layingFactor(dayLengthHours(date, latitude));
}

/** Mean seasonal target over [from, to); 0 when the range is empty. */
export function averageTarget(
  breeds: BreedRate[],
  from: DateOnly,
  to: DateOnly,
  latitude: number,
): number {
  let sum = 0;
  let n = 0;
  for (let d = from; d < to; d = addDaysDateOnly(d, 1)) {
    sum += seasonalTarget(breeds, d, latitude);
    n++;
  }
  return n === 0 ? 0 : sum / n;
}

export function weekTargets(breeds: BreedRate[], dates: DateOnly[], latitude: number): number[] {
  return dates.map((d) => seasonalTarget(breeds, d, latitude));
}

export function seasonNote(date: DateOnly, latitude: number): string | null {
  if (layingFactor(dayLengthHours(date, latitude)) >= SEASON_NOTE_BELOW) return null;
  return `Lower for ${formatDateOnly(date, "MMMM")}'s short days`;
}
