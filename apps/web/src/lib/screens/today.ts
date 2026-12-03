import {
  NO_VALUE,
  formatDateOnly,
  formatMoney,
  formatPerDozen,
  type BreedInfo,
  type DateOnly,
  type TrendStatsValues,
} from "@flocknerd/shared";

/** "Tuesday, December 1 · 16 hens"; the date alone when the flock has no hens. */
export function todaySubtitle(today: DateOnly, birds: number): string {
  const date = formatDateOnly(today, "EEEE, MMMM d");
  if (!(birds > 0)) return date;
  return `${date} · ${birds} ${birds === 1 ? "hen" : "hens"}`;
}

const MAX_COUNT = 999;

/**
 * The hero count typed into its input: digits only (after trimming), clamped to 0–999; empty is 0.
 * Anything else is `null`, and the input keeps its last valid value.
 */
export function parseHeroCount(text: string): number | null {
  const t = text.trim();
  if (t === "") return 0;
  if (!/^\d+$/.test(t)) return null;
  return Math.min(MAX_COUNT, Number(t));
}

/** Breed rows with a `name` as the shared Trends `BreedInfo` (`label`). */
export function breedInfoFrom(
  rows: { id: string; name: string; count: number; averageProduction: number; deleted: boolean }[],
): BreedInfo[] {
  return rows.map((r) => ({
    id: r.id,
    label: r.name,
    count: r.count,
    averageProduction: r.averageProduction,
    deleted: r.deleted,
  }));
}

export type Tile = {
  key: "perDozen" | "spent" | "layRate" | "bestDay" | "daysLogged";
  label: string;
  value: string;
  sub: string;
  variant: "hero" | "plain";
  valueTone?: "warm" | "primary";
};

/** Today's three stat tiles over the last 30 days. `stats.layRate` is already in percentage points. */
export function todayTiles(stats: TrendStatsValues): Tile[] {
  return [
    {
      key: "perDozen",
      label: "Per dozen",
      value: formatPerDozen(stats.perDozen),
      sub: "last 30 days",
      variant: "hero",
    },
    {
      key: "spent",
      label: "Spent",
      value: formatMoney(stats.spent, { whole: true }),
      sub: "last 30 days",
      variant: "plain",
      valueTone: "warm",
    },
    {
      key: "layRate",
      label: "Lay rate",
      value: stats.layRate === null ? NO_VALUE : `${Math.round(stats.layRate)}%`,
      sub: "per hen a day",
      variant: "plain",
      valueTone: "primary",
    },
  ];
}

/** The Last 7 days card's meta; nothing when the flock has no target. */
export function weekMeta(percent: number | null): string | null {
  return percent === null ? null : `${percent}% of breed target`;
}
