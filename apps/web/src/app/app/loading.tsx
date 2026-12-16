import {
  BarRowsBone,
  Bone,
  ChartBone,
  PillBone,
  SkeletonCard,
  SkeletonHeader,
  SkeletonPage,
  StatTilesBone,
  TextBone,
} from "../../components/homestead/ui/Skeleton";

/** Today (/app): every other /app route has its own loading state. Mirrors TodayScreen. */
export default function Loading() {
  return (
    <SkeletonPage label="Loading today…">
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
          <HeroBone />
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
        </div>
        <div className="flex min-w-0 flex-[1.5_1_440px] flex-col gap-5">
          <SkeletonCard title="w-28" meta="w-36">
            <ChartBone height={176} />
          </SkeletonCard>
          <StatTilesBone count={3} />
          <SkeletonCard title="w-24" meta="w-20">
            <BarRowsBone rows={3} />
          </SkeletonCard>
        </div>
      </div>
    </SkeletonPage>
  );
}

/** The teal EggHeroCard: title and pill, the stepper, the three readouts, Log and Add details. */
function HeroBone() {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-[28px] bg-hs-hero p-6">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <TextBone line="h-[22px]" tone="hero" className="w-24" />
        <Bone tone="hero" className="h-6 w-24 rounded-xl" />
      </div>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <Bone tone="hero" className="size-14 shrink-0 rounded-full" />
        <TextBone line="h-[clamp(4rem,22vw,6.5rem)]" tone="hero" className="w-24" center />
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
