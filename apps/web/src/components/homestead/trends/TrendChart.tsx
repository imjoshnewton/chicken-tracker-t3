"use client";

import { bestDayLabel, formatPerDay, formatTarget, type TrendBar, type TrendsSummary } from "@flocknerd/shared";
import { useMemo } from "react";
import { trendChartModel } from "../../../lib/screens/charts";
import { trendChartLabel } from "../../../lib/screens/trends";
import { Card } from "../ui/Card";
import { HsBarChart } from "../ui/HsBarChart";

const TREND_CHART_HEIGHT = 220;

/** The range's total and daily average over a bar a day (or a bucket), the target line and the best day. */
export function TrendChart({
  bars,
  targetRatio,
  summary,
  target,
  axis,
  a11y,
}: {
  bars: TrendBar[];
  targetRatio: number | null;
  summary: TrendsSummary;
  target: number | null;
  axis: { fromLabel: string; toLabel: string };
  a11y: { label: string; value: string };
}) {
  const model = useMemo(() => trendChartModel(bars, targetRatio), [bars, targetRatio]);
  const { label, description } = trendChartLabel(a11y);
  const showTarget = target !== null && target > 0;
  return (
    <Card>
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
          <span className="font-display text-[4rem] font-extrabold leading-[4rem] text-hs-primary tabular-nums">
            {summary.total}
          </span>
          <span className="min-w-0 text-base text-hs-text-accent tabular-nums">
            {`eggs · ${formatPerDay(summary.avgPerDay)} a day`}
          </span>
        </div>
        {showTarget ? (
          <span className="min-w-0 text-sm font-semibold text-hs-warm-text tabular-nums">
            {`Target ${formatTarget(target)} a day`}
          </span>
        ) : null}
      </div>
      <HsBarChart kind="trend" model={model} height={TREND_CHART_HEIGHT} label={label} description={description} />
      <div className="flex min-w-0 flex-wrap justify-between gap-x-3 gap-y-1 text-[0.8125rem] text-hs-text-muted tabular-nums">
        <span className="min-w-0">{axis.fromLabel}</span>
        <span className="min-w-0 text-center">{bestDayLabel(summary)}</span>
        <span className="min-w-0">{axis.toLabel}</span>
      </div>
    </Card>
  );
}
