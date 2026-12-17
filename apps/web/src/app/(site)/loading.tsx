import { Bone } from "../../components/homestead/ui/Skeleton";
import { SiteSkeleton } from "../../components/site/SiteSkeleton";

/** Mirrors the home page: the teal hero, then the first feature row. */
export default function Loading() {
  return (
    <SiteSkeleton label="Loading home page…" className="pt-2">
      <div aria-hidden="true" className="flex min-h-[520px] flex-col justify-center gap-[22px] rounded-[36px] bg-hs-hero p-[clamp(24px,4.4vw,56px)]">
        <Bone tone="hero" className="h-7 w-56 rounded-2xl" />
        <Bone tone="hero" className="h-14 w-full max-w-[520px]" />
        <Bone tone="hero" className="h-14 w-2/3 max-w-[420px]" />
        <Bone tone="hero" className="h-24 w-full max-w-[560px]" />
        <Bone tone="hero" className="h-14 w-44 rounded-full" />
      </div>
      <div className="mt-[132px] flex flex-wrap items-center gap-14">
        <div className="flex min-w-0 flex-[1.1_1_380px] flex-col gap-4">
          <Bone className="h-7 w-24 rounded-2xl" />
          <Bone className="h-10 w-3/4" />
          <Bone className="h-16 w-full" />
        </div>
        <Bone className="h-[520px] min-w-0 max-w-[440px] flex-[1_1_320px] rounded-[36px]" />
      </div>
    </SiteSkeleton>
  );
}
