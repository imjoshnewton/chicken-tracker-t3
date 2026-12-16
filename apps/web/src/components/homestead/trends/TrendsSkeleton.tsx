import {
  BarCardSkeleton,
  ChartBone,
  SegmentedBone,
  SkeletonCard,
  SkeletonHeader,
  SkeletonPage,
  StatTilesBone,
  TextBone,
  type SkeletonHeading,
} from "../ui/Skeleton";

/** The half-width cards row, as in TrendsScreen. */
const HALF = "flex min-w-0 flex-[1_1_320px] flex-col *:flex-1";

/** Trends while it loads (its loading.tsx and TrendsScreen's own): range control, chart, four tiles, two cards. */
export function TrendsSkeleton({ heading }: { heading?: SkeletonHeading }) {
  return (
    <SkeletonPage label="Loading trends…" heading={heading}>
      <SkeletonHeader subtitle="w-40" title="w-40" actions={<SegmentedBone count={4} />} />
      <TrendChartSkeleton />
      <StatTilesBone count={4} />
      <div className="flex min-w-0 flex-wrap gap-5">
        <div className={HALF}>
          <BarCardSkeleton />
        </div>
        <div className={HALF}>
          <BarCardSkeleton meta="w-24" />
        </div>
      </div>
    </SkeletonPage>
  );
}

/** The TrendChart card: total and average, the chart, and its axis line. */
export function TrendChartSkeleton() {
  return (
    <SkeletonCard>
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
          <TextBone line="h-16" className="w-24" />
          <TextBone line="h-6" className="w-36" />
        </div>
        <TextBone line="h-5" className="w-32" />
      </div>
      <ChartBone height={220} />
      <div className="flex min-w-0 flex-wrap justify-between gap-x-3 gap-y-1">
        <TextBone line="h-5" className="w-14" />
        <TextBone line="h-5" className="w-28" />
        <TextBone line="h-5" className="w-14" />
      </div>
    </SkeletonCard>
  );
}
