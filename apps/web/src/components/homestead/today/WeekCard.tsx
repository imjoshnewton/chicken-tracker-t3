"use client";

import { weekChartValue, type WeekBar } from "@flocknerd/shared";
import { useMemo } from "react";
import { weekChartModel } from "../../../lib/screens/charts";
import { weekMeta } from "../../../lib/screens/today";
import { Card } from "../ui/Card";
import { HsBarChart } from "../ui/HsBarChart";

/** The value row, 120 px of bars and the day labels, as in the wide mockup. */
const WEEK_CHART_HEIGHT = 176;

/** Last 7 days: one bar a day, today's a dashed outline until logged. */
export function WeekCard({
  bars,
  percent,
  note,
}: {
  bars: WeekBar[];
  percent: number | null;
  note?: string | null;
}) {
  const model = useMemo(() => weekChartModel(bars), [bars]);
  const meta = weekMeta(percent);
  return (
    <Card title="Last 7 days" meta={meta ?? undefined}>
      <HsBarChart
        kind="week"
        model={model}
        height={WEEK_CHART_HEIGHT}
        label="Eggs per day for the last 7 days"
        description={weekChartValue(bars, percent)}
      />
      {note ? <p className="min-w-0 text-[0.8125rem] text-hs-text-muted">{note}</p> : null}
    </Card>
  );
}
