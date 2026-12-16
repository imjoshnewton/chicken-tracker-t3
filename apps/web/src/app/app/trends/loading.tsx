import {
  BarRowsBone,
  ChartBone,
  SegmentedBone,
  SkeletonCard,
  SkeletonHeader,
  SkeletonPage,
  StatTilesBone,
  TextBone,
} from "../../../components/homestead/ui/Skeleton";

/** The half-width cards row, as in TrendsScreen. */
const HALF = "flex min-w-0 flex-[1_1_320px] flex-col *:flex-1";

/** Mirrors TrendsScreen: range control, the eggs chart card, four tiles, then breed and spending cards. */
export default function Loading() {
  return (
    <SkeletonPage label="Loading trends…">
      <SkeletonHeader subtitle="w-40" title="w-40" actions={<SegmentedBone count={4} />} />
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
      <StatTilesBone count={4} />
      <div className="flex min-w-0 flex-wrap gap-5">
        <div className={HALF}>
          <SkeletonCard title="w-24" meta="w-20">
            <BarRowsBone rows={3} />
          </SkeletonCard>
        </div>
        <div className={HALF}>
          <SkeletonCard title="w-24" meta="w-24">
            <BarRowsBone rows={3} />
          </SkeletonCard>
        </div>
      </div>
    </SkeletonPage>
  );
}
