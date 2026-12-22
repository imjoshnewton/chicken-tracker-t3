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

/** Today while it loads (the /app loading state and TodayScreen's own): mirrors TodayForFlock. */
export function TodaySkeleton({ heading }: { heading?: SkeletonHeading }) {
  return (
    <SkeletonPage label="Loading today…" heading={heading}>
      <SkeletonHeader
        subtitle="w-48"
        title="w-56"
        actions={
          <>
            <PillBone className="w-[7.5rem]" />
            <PillBone className="w-[8.5rem]" />
          </>
        }
      />
      <div className="flex min-w-0 flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
          <EggHeroSkeleton />
          <ChoresSkeleton />
        </div>
        <div className="flex min-w-0 flex-[1.5_1_440px] flex-col gap-5">
          <WeekSkeleton />
          <StatTilesBone count={3} />
          <BarCardSkeleton />
        </div>
      </div>
    </SkeletonPage>
  );
}

/** The teal EggHeroCard: title and pill, the stepper, the three readouts, Log and Add details. */
export function EggHeroSkeleton() {
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-[28px] bg-hs-hero p-5 sm:gap-4 sm:p-6">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <TextBone line="h-[22px]" tone="hero" className="w-24" />
        <Bone tone="hero" className="h-6 w-24 rounded-xl" />
      </div>
      {/* EggScene: the 3D carton, then the Carton / Basket switch. */}
      <div className="flex flex-col items-center sm:gap-2">
        <div className="h-[132px] sm:h-[220px]" />
        <Bone tone="hero" className="h-[34px] w-36 rounded-full" />
      </div>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <Bone tone="hero" className="size-14 shrink-0 rounded-full" />
        <TextBone line="h-[clamp(4rem,20vw,5rem)] sm:h-[6.5rem]" tone="hero" className="w-24" center />
        <Bone tone="hero" className="size-14 shrink-0 rounded-full" />
      </div>
      <div className="grid min-w-0 grid-cols-3 rounded-2xl bg-hs-hero-strip py-2.5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={`flex min-w-0 flex-col items-center gap-0.5 px-1 ${i === 1 ? "border-x border-hs-hero-divider" : ""}`}
          >
            <TextBone line="h-4" tone="hero" className="w-12" center />
            <TextBone line="h-[33px]" tone="hero" className="w-10" center />
          </div>
        ))}
      </div>
      <Bone tone="hero" className="h-[3.25rem] w-full rounded-full" />
      <div className="flex h-11 items-center justify-center">
        <Bone tone="hero" className="h-3.5 w-24 rounded-md" />
      </div>
    </div>
  );
}

/** The Chores card: a few rows of tick, title and meta. */
export function ChoresSkeleton() {
  return (
    <SkeletonCard title="w-20" meta="w-20">
      <div className="flex min-w-0 flex-col">
        {["w-40", "w-32", "w-44"].map((w) => (
          <div key={w} className="flex min-h-12 min-w-0 items-center gap-3 border-t border-hs-divider">
            <Bone className="size-[26px] shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <TextBone line="h-[22px]" className={w} />
            </div>
            <TextBone line="h-5" className="w-12" />
          </div>
        ))}
      </div>
    </SkeletonCard>
  );
}

/** The Last 7 days card. */
export function WeekSkeleton() {
  return (
    <SkeletonCard title="w-28" meta="w-36">
      <ChartBone height={176} />
    </SkeletonCard>
  );
}
