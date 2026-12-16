import {
  Bone,
  HeroStripBone,
  PillBone,
  SkeletonCard,
  SkeletonHeader,
  SkeletonPage,
  TextBone,
  type SkeletonHeading,
} from "../ui/Skeleton";

/** Flock while it loads (its loading.tsx and FlockScreen's own). */
export function FlockSkeleton({ heading }: { heading?: SkeletonHeading }) {
  return (
    <SkeletonPage label="Loading flock…" heading={heading}>
      <SkeletonHeader
        subtitle="w-12"
        title="w-52"
        actions={
          <>
            <PillBone className="w-28" />
            <PillBone className="w-44" />
          </>
        }
      />
      <FlockBodySkeleton />
    </SkeletonPage>
  );
}

/** Below the header: photo, strip and About on the left; Breeds and Recurring chores on the right. */
export function FlockBodySkeleton() {
  return (
    <div className="flex min-w-0 flex-wrap items-start gap-5">
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-5">
        <Bone className="h-60 w-full rounded-[24px]" />
        <HeroStripBone count={3} className="grid-cols-3" cellClass={(i) => (i > 0 ? "border-l border-hs-hero-divider" : "")} />
        <SkeletonCard title="w-16">
          <div className="flex min-w-0 flex-col gap-1.5">
            <TextBone line="h-[22px]" className="w-full" />
            <TextBone line="h-[22px]" className="w-2/3" />
            <TextBone line="h-5" className="w-20" />
          </div>
        </SkeletonCard>
      </div>
      <div className="flex min-w-0 flex-[1.6_1_460px] flex-col gap-5">
        <SkeletonCard title="w-20" meta="w-20">
          <div className="flex min-w-0 flex-col">
            <div className="h-9" />
            {["w-32", "w-24", "w-28"].map((w) => (
              <div key={w} className="flex min-w-0 items-center gap-3 border-t border-hs-divider py-3">
                <Bone className="size-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1">
                  <TextBone line="h-[22px]" className={w} />
                </div>
                <TextBone line="h-[22px]" className="w-8" />
                <TextBone line="h-[22px]" className="w-12" />
                <Bone className="size-9 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
        </SkeletonCard>
        <SkeletonCard title="w-40" meta="w-20">
          <div className="flex min-w-0 flex-col">
            {["w-36", "w-28"].map((w) => (
              // RecurringChoresCard's row grid: the title spans two rows beside recurrence over date, until `wide`.
              <div
                key={w}
                className="grid min-h-[3.25rem] min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-t border-hs-divider py-1 wide:grid-cols-[minmax(0,1fr)_90px_minmax(150px,auto)]"
              >
                <div className="row-span-2 flex min-h-11 min-w-0 items-center wide:row-span-1">
                  <TextBone line="h-[22px]" className={w} />
                </div>
                <TextBone line="h-5 justify-end wide:justify-start" className="w-16" />
                <TextBone line="h-5 justify-end" className="w-20" />
              </div>
            ))}
          </div>
        </SkeletonCard>
      </div>
    </div>
  );
}
