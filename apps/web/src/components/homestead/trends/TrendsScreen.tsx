"use client";

import {
  TRENDS_RANGE_OPTIONS,
  breedRateRows,
  buildTrendBars,
  dailyTarget,
  flockBirds,
  trendChartA11y,
  trendStats,
  trendsAxisLabels,
  trendsSummary,
  trendsWindow,
  type DateOnly,
  type DayRow,
  type TrendsRange,
  type TrendsWindow,
} from "@flocknerd/shared";
import { keepPreviousData } from "@tanstack/react-query";
import { trpc } from "@utils/trpc";
import { useMemo, useState, type ReactNode } from "react";
import { spendingRows, trendTiles } from "../../../lib/screens/trends";
import type { ShellFlock } from "../../../lib/shell/current-flock";
import { useCurrentFlock } from "../../shell/CurrentFlockProvider";
import { BreedRatesCard } from "../today/BreedRatesCard";
import { RangeTiles } from "../today/RangeTiles";
import { PageHeader } from "../ui/PageHeader";
import { Segmented } from "../ui/Segmented";
import { StateCard } from "../ui/StateCard";
import { useToday } from "../ui/useToday";
import { HOMESTEAD_MAIN } from "../ui/Layout";
import { SpendingCard } from "./SpendingCard";
import { TrendChart } from "./TrendChart";

const TITLE_ID = "trends-title";
/** The two-card row's halves: side by side when wide, stacked below ~800 px of content. */
const HALF = "flex min-w-0 flex-[1_1_320px] flex-col *:flex-1";

const RANGE_OPTIONS = TRENDS_RANGE_OPTIONS.map((o) => ({ value: o.value, label: o.label }));

/** Trends at `/app/trends`: eggs over a range, the stats behind them, eggs by breed and spending. */
export function TrendsScreen() {
  const today = useToday();
  const { current } = useCurrentFlock();

  if (today === null) {
    return (
      <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
        <PageHeader id={TITLE_ID} title="Trends" />
        <StateCard busy message="Loading trends…" />
      </main>
    );
  }
  if (!current) {
    return (
      <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
        <PageHeader id={TITLE_ID} title="Trends" />
        <StateCard
          title="Add your first flock"
          message="Add a flock to see how your hens are laying."
          action={{ label: "Add a flock", href: "/app/flocks" }}
        />
      </main>
    );
  }
  // A new flock starts from nothing: the previous flock's numbers are never kept on screen.
  return <TrendsForFlock key={current.id} today={today} flock={current} />;
}

type Query = {
  isError: boolean;
  isFetching: boolean;
  isPlaceholderData: boolean;
  data: unknown;
  refetch: () => Promise<unknown>;
};

/** Data for the selected range (not the previous range's placeholder). */
const fresh = (q: Query) => q.data !== undefined && !q.isPlaceholderData;

/**
 * A card's state from the queries it needs: `null` when there is something to show (fresh data, or
 * the previous range's while the new one loads), an error card with "Try again" when one of the
 * selected range's queries failed, else a loading line.
 */
function waitFor(queries: Query[], hasShown: boolean, what: string): ReactNode | null {
  const missing = queries.filter((q) => !fresh(q));
  if (missing.length === 0) return null;
  const failed = missing.filter((q) => q.isError && !q.isFetching);
  if (failed.length > 0) {
    return (
      <StateCard
        message={`Couldn't load ${what}.`}
        action={{ label: "Try again", onClick: () => failed.forEach((q) => void q.refetch()) }}
      />
    );
  }
  if (hasShown) return null;
  return <StateCard busy message={`Loading ${what}…`} />;
}

/**
 * The last non-null `value`. A card keeps showing its previous range until all of the new range's
 * data has arrived, so its numbers, bars and labels always belong to one range.
 */
function useKept<T>(value: T | null): T | null {
  const [kept, setKept] = useState<T | null>(value);
  if (value !== null && value !== kept) setKept(value);
  return value ?? kept;
}

type Snapshot<T> = { range: TrendsRange; w: TrendsWindow; data: T };

function TrendsForFlock({ today, flock }: { today: DateOnly; flock: ShellFlock }) {
  const flockId = flock.id;
  const [range, setRange] = useState<TrendsRange>("30d");

  const w = trendsWindow(range, today);
  const input = { flockId, from: w.from, to: w.to };
  const keep = { placeholderData: keepPreviousData };
  const totalsQuery = trpc.stats.getDailyTotals.useQuery(input, keep);
  const expensesQuery = trpc.stats.getRangeExpenses.useQuery(input, keep);
  const ratesQuery = trpc.stats.getBreedRates.useQuery(input, keep);
  const breedsQuery = trpc.flocks.getFlockBreeds.useQuery({ flockId, includeDeleted: true });

  const breeds = breedsQuery.data;
  const liveBreeds = useMemo(() => (breeds ? breeds.filter((b) => !b.deleted) : null), [breeds]);
  const target = liveBreeds ? dailyTarget(liveBreeds) : null;
  const birds = liveBreeds ? flockBirds(liveBreeds) : null;

  // Each query's data tagged with the range it belongs to, once it is the selected range's.
  const totalsFresh = fresh(totalsQuery);
  const expensesFresh = fresh(expensesQuery);
  const ratesFresh = fresh(ratesQuery);
  const totalsNow = useMemo<Snapshot<DayRow[]> | null>(
    () =>
      totalsFresh && totalsQuery.data
        ? { range, w: trendsWindow(range, today), data: totalsQuery.data as DayRow[] }
        : null,
    [totalsFresh, totalsQuery.data, range, today],
  );
  const expensesNow = useMemo<Snapshot<{ category: string; total: number }[]> | null>(
    () =>
      expensesFresh && expensesQuery.data
        ? { range, w: trendsWindow(range, today), data: expensesQuery.data }
        : null,
    [expensesFresh, expensesQuery.data, range, today],
  );
  const ratesNow = useMemo<Snapshot<{ breedId: string | null; total: number }[]> | null>(
    () =>
      ratesFresh && ratesQuery.data ? { range, w: trendsWindow(range, today), data: ratesQuery.data } : null,
    [ratesFresh, ratesQuery.data, range, today],
  );
  const pairNow = useMemo(
    () => (totalsNow && expensesNow ? { totals: totalsNow, expenses: expensesNow } : null),
    [totalsNow, expensesNow],
  );

  const chartSnap = useKept(totalsNow);
  const tilesSnap = useKept(pairNow);
  const ratesSnap = useKept(ratesNow);
  const spendSnap = useKept(expensesNow);

  const chart = useMemo(() => {
    if (!chartSnap || !liveBreeds) return null;
    const summary = trendsSummary(chartSnap.data, chartSnap.w);
    const { bars, targetRatio } = buildTrendBars(chartSnap.data, chartSnap.w, target, summary.bestDay?.date ?? null);
    return {
      summary,
      bars,
      targetRatio,
      axis: trendsAxisLabels(chartSnap.range, chartSnap.w),
      a11y: trendChartA11y(chartSnap.range, summary, target),
    };
  }, [chartSnap, liveBreeds, target]);

  const tiles = useMemo(() => {
    if (!tilesSnap || birds === null) return null;
    const summary = trendsSummary(tilesSnap.totals.data, tilesSnap.totals.w);
    return trendTiles(summary, trendStats(summary, tilesSnap.expenses.data, birds));
  }, [tilesSnap, birds]);

  const rateRows = useMemo(
    () => (ratesSnap && breeds ? breedRateRows(ratesSnap.data, breeds, ratesSnap.w.days) : null),
    [ratesSnap, breeds],
  );

  const spending = useMemo(() => {
    if (!spendSnap) return null;
    const total = spendSnap.data.reduce((s, e) => s + (Number.isFinite(e.total) ? e.total : 0), 0);
    return { rows: spendingRows(spendSnap.data), total };
  }, [spendSnap]);

  const chartWait = waitFor([totalsQuery, breedsQuery], !!chartSnap, "eggs");
  const tilesWait = waitFor([totalsQuery, expensesQuery, breedsQuery], !!tilesSnap, "stats");
  const ratesWait = waitFor([ratesQuery, breedsQuery], !!ratesSnap, "eggs by breed");
  const spendWait = waitFor([expensesQuery], !!spendSnap, "spending");

  const subtitle = (
    <span className="flex min-w-0">
      <span className="min-w-0 truncate" title={flock.name}>
        {flock.name}
      </span>
      {birds !== null ? (
        <span className="shrink-0 whitespace-pre">{` · ${birds} ${birds === 1 ? "hen" : "hens"}`}</span>
      ) : null}
    </span>
  );

  return (
    <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
      <PageHeader
        id={TITLE_ID}
        subtitle={subtitle}
        title="Trends"
        actions={<Segmented<TrendsRange> label="Range" options={RANGE_OPTIONS} value={range} onChange={setRange} />}
      />

      {chartWait ?? (chart ? <TrendChart target={target} {...chart} /> : null)}
      {tilesWait ?? (tiles ? <RangeTiles tiles={tiles} /> : null)}

      <div className="flex min-w-0 flex-wrap gap-5">
        <div className={HALF}>
          {ratesWait ?? (rateRows ? <BreedRatesCard rows={rateRows} flockHref={`/app/flocks/${flockId}`} /> : null)}
        </div>
        <div className={HALF}>
          {spendWait ?? (spending ? <SpendingCard rows={spending.rows} total={spending.total} /> : null)}
        </div>
      </div>
    </main>
  );
}
