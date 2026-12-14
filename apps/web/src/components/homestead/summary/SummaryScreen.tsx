"use client";

import {
  averageTarget,
  firstOfNextMonthDateOnly,
  formatTarget,
  monthStartDateOnly,
  monthStepper,
  monthTitle,
  summaryBreedRows,
  summaryHeadline,
  seasonNote,
  summaryShareText,
  type DateOnly,
  type MonthSummary,
} from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { LuChevronLeft, LuChevronRight } from "react-icons/lu";
import { trendChartModel } from "../../../lib/screens/charts";
import { summaryHref } from "../../../lib/screens/flock";
import { isNotFound, retryUnlessNotFound as retry } from "../../../lib/screens/query-errors";
import { shownSummary, summaryChart, summaryMonthFromSearch, summaryTiles } from "../../../lib/screens/summary";
import { spendingRows } from "../../../lib/screens/trends";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { useCurrentFlock } from "../../shell/CurrentFlockProvider";
import { ARIA_DISABLED } from "../ui/Buttons";
import { BreedRatesCard } from "../today/BreedRatesCard";
import { RangeTiles } from "../today/RangeTiles";
import { SpendingCard } from "../trends/SpendingCard";
import { Card } from "../ui/Card";
import { HsBarChart } from "../ui/HsBarChart";
import { HOMESTEAD_MAIN } from "../ui/Layout";
import { PageHeader } from "../ui/PageHeader";
import { StateCard } from "../ui/StateCard";
import { latitudeWaitable, useFlockLatitude } from "../ui/useFlockLatitude";
import { useToday } from "../ui/useToday";
import { waitFor, type Waitable } from "../ui/waitFor";
import { ShareButton } from "./ShareButton";
import { SummaryHeadline } from "./SummaryHeadline";

const TITLE_ID = "summary-title";
const CHART_HEIGHT = 150;
/** The two-card row's halves: side by side when wide, stacked below ~800 px of content. */
const HALF = "flex min-w-0 flex-[1_1_320px] flex-col *:flex-1";
/** The month stepper's round 44 px outline buttons. */
const STEP = `inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-hs-border bg-hs-surface text-hs-primary ${COLOR_TRANSITION}`;

/**
 * The monthly summary at `/app/flocks/[flockId]/summary?month=MM&year=YYYY`: the month's eggs beside a day-by-day
 * chart, four stats, eggs by breed and spending. `month` / `year` are the URL's raw values; the month is
 * read against the browser's day. Keyed by flock in the page, so a flock switch starts from nothing.
 */
export function SummaryScreen({
  flockId,
  month,
  year,
}: {
  flockId: string;
  month: string | undefined;
  year: string | undefined;
}) {
  const today = useToday();
  if (today === null) {
    return (
      <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
        <PageHeader id={TITLE_ID} title="Monthly summary" />
        <StateCard busy message="Loading summary…" />
      </main>
    );
  }
  return <SummaryForDay flockId={flockId} month={month} year={year} today={today} />;
}

function SummaryForDay({
  flockId,
  month,
  year,
  today,
}: {
  flockId: string;
  month: string | undefined;
  year: string | undefined;
  today: DateOnly;
}) {
  const m = summaryMonthFromSearch(month, year, today);
  const stepper = monthStepper(m, today);
  const title = monthTitle(m);

  // No placeholder data: a new month shows loading, never the previous month's numbers.
  const summaryQuery = trpc.stats.getMonthSummary.useQuery({ flockId, month: m, today }, { retry });
  const breedsQuery = trpc.flocks.getFlockBreeds.useQuery({ flockId, includeDeleted: true }, { retry });

  // The route's flock is the shell's current flock; the list only names it.
  const { flocks } = useCurrentFlock();
  const flockName = flocks.find((f) => f.id === flockId)?.name ?? "Your flock";

  const summary: MonthSummary | null = shownSummary(summaryQuery.data, m);
  const breeds = breedsQuery.data;
  const latitude = useFlockLatitude(flockId);
  // The month's average seasonal target, from live breeds only (the full list still feeds the breed rows).
  const target = useMemo(() => {
    if (!breeds || latitude === null) return null;
    const from = monthStartDateOnly(m);
    return averageTarget(
      breeds.filter((b) => !b.deleted),
      from,
      firstOfNextMonthDateOnly(from),
      latitude,
    );
  }, [breeds, latitude, m]);
  const note = latitude !== null && target !== null && target > 0 ? seasonNote(`${m}-15`, latitude) : null;

  const view = useMemo(() => {
    if (!summary || !breeds || target === null) return null;
    const chart = summaryChart(summary, target, flockName);
    return {
      headline: summaryHeadline(summary, flockName, target),
      chart,
      model: trendChartModel(chart.bars, chart.targetRatio),
      tiles: summaryTiles(summary),
      breedRows: summaryBreedRows(summary, breeds),
      spending: spendingRows(summary.expensesByCategory),
      shareText: summaryShareText(summary, flockName, target),
    };
  }, [summary, breeds, target, flockName]);

  const header = (actions: ReactNode) => (
    <PageHeader
      id={TITLE_ID}
      subtitle={
        <span className="flex min-w-0">
          <span className="min-w-0 truncate" title={flockName}>
            {flockName}
          </span>
          <span className="shrink-0 whitespace-pre"> · monthly summary</span>
        </span>
      }
      title={title}
      actions={actions}
    />
  );

  if (isNotFound(summaryQuery.error) || isNotFound(breedsQuery.error)) {
    return (
      <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
        {header(null)}
        <StateCard message="This flock isn't available." action={{ label: "Go to Today", href: "/app" }} />
      </main>
    );
  }

  // The summary as `waitFor` sees it: another month's data (never expected) counts as missing.
  const summaryWait: Waitable = {
    isError: summaryQuery.isError,
    isFetching: summaryQuery.isFetching,
    data: summary ?? undefined,
    refetch: summaryQuery.refetch,
  };
  const wait = waitFor([summaryWait, breedsQuery, latitudeWaitable(latitude)], "this month");

  return (
    <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
      {header(
        <>
          <Link
            href={summaryHref(flockId, stepper.prev.month)}
            aria-label={stepper.prev.accessibilityLabel}
            className={`${STEP} hover:bg-hs-bg ${FOCUS_RING}`}
          >
            <LuChevronLeft aria-hidden="true" size={20} strokeWidth={2.2} />
          </Link>
          {/* One link whether or not there is a next month: at the current month it is aria-disabled and ignores
              clicks, so a focused Next keeps focus when stepping lands on today's month. */}
          <Link
            href={summaryHref(flockId, stepper.next ? stepper.next.month : m)}
            aria-label={stepper.next ? stepper.next.accessibilityLabel : "Next month"}
            aria-disabled={stepper.next ? undefined : true}
            onClick={(e) => {
              if (!stepper.next) e.preventDefault();
            }}
            className={`${STEP} ${stepper.next ? "hover:bg-hs-bg" : ARIA_DISABLED} ${FOCUS_RING}`}
          >
            <LuChevronRight aria-hidden="true" size={20} strokeWidth={2.2} />
          </Link>
          <ShareButton
            text={view?.shareText ?? ""}
            title={`${flockName}, ${title}`}
            disabled={view === null}
          />
        </>,
      )}
      {note && !wait ? <p className="min-w-0 text-[0.8125rem] text-hs-text-muted">{note}</p> : null}

      {wait ??
        (summary && view ? (
          <>
            <div className="flex min-w-0 flex-wrap items-stretch gap-5">
              <SummaryHeadline flockName={flockName} headline={view.headline} />
              <Card
                title="Day by day"
                meta={target !== null && target > 0 ? `Target ${formatTarget(target)}` : undefined}
                className="flex-[2_1_460px]"
              >
                <HsBarChart
                  kind="trend"
                  model={view.model}
                  height={CHART_HEIGHT}
                  label={view.chart.label}
                  description={view.chart.description}
                />
                <div className="flex min-w-0 justify-between gap-3 text-[0.8125rem] text-hs-text-muted tabular-nums">
                  <span className="min-w-0">{view.chart.fromLabel}</span>
                  <span className="min-w-0">{view.chart.toLabel}</span>
                </div>
              </Card>
            </div>

            <RangeTiles tiles={view.tiles} />

            <div className="flex min-w-0 flex-wrap gap-5">
              <div className={HALF}>
                <BreedRatesCard rows={view.breedRows} flockHref={`/app/flocks/${flockId}`} />
              </div>
              <div className={HALF}>
                <SpendingCard
                  rows={view.spending}
                  total={summary.totalSpent}
                  emptyText="No expenses this month."
                />
              </div>
            </div>
          </>
        ) : null)}
    </main>
  );
}
