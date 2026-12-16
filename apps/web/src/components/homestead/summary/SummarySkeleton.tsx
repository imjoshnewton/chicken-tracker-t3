import {
  BarCardSkeleton,
  Bone,
  ChartBone,
  PillBone,
  SkeletonCard,
  SkeletonHeader,
  SkeletonPage,
  StatTilesBone,
  TextBone,
  type SkeletonHeading,
} from "../ui/Skeleton";

/** The half-width cards row, as in SummaryScreen. */
const HALF = "flex min-w-0 flex-[1_1_320px] flex-col *:flex-1";

/** The monthly summary while it loads (its loading.tsx and SummaryScreen's own). */
export function SummarySkeleton({ heading }: { heading?: SkeletonHeading }) {
  return (
    <SkeletonPage label="Loading summary…" heading={heading}>
      <SkeletonHeader
        subtitle="w-56"
        title="w-48"
        actions={
          <>
            <Bone className="size-11 rounded-full" />
            <Bone className="size-11 rounded-full" />
            <PillBone className="w-36" />
          </>
        }
      />
      <SummaryBodySkeleton />
    </SkeletonPage>
  );
}

/** Below the header: headline beside the day-by-day chart, four tiles, breed and spending cards. */
export function SummaryBodySkeleton() {
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex min-w-0 flex-wrap items-stretch gap-5">
        <div className="flex min-w-0 flex-[1_1_300px] flex-col justify-center gap-2 rounded-[24px] border border-hs-border bg-hs-surface p-5">
          <TextBone line="h-5" className="w-28" />
          <TextBone line="h-24" className="w-36" />
          <TextBone line="h-[22px]" className="w-48" />
        </div>
        <SkeletonCard title="w-28" meta="w-20" className="flex-[2_1_460px]">
          <ChartBone height={150} />
          <div className="flex min-w-0 justify-between gap-3">
            <TextBone line="h-5" className="w-14" />
            <TextBone line="h-5" className="w-14" />
          </div>
        </SkeletonCard>
      </div>
      <StatTilesBone count={4} />
      <div className="flex min-w-0 flex-wrap gap-5">
        <div className={HALF}>
          <BarCardSkeleton />
        </div>
        <div className={HALF}>
          <BarCardSkeleton meta="w-24" />
        </div>
      </div>
    </div>
  );
}
