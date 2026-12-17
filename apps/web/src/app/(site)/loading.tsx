import { Bone } from "../../components/homestead/ui/Skeleton";
import { SiteSkeleton } from "../../components/site/SiteSkeleton";

/** Mirrors the home page: the teal hero with the Today screen's box (stacked under the text on phones), then the first feature row. */
export default function Loading() {
  return (
    <SiteSkeleton label="Loading home page…" className="pt-2">
      <div aria-hidden="true" className="flex flex-wrap items-stretch overflow-hidden rounded-[36px] bg-hs-hero">
        <div className="flex min-w-0 flex-[1.25_1_420px] flex-col justify-center gap-[22px] py-[clamp(36px,5vw,64px)] pl-[clamp(24px,4.4vw,56px)] pr-6">
          <Bone tone="hero" className="h-7 w-56 max-w-full rounded-2xl" />
          <Bone tone="hero" className="h-14 w-full max-w-[520px]" />
          <Bone tone="hero" className="h-14 w-2/3 max-w-[420px]" />
          <Bone tone="hero" className="h-[174px] w-full max-w-[560px]" />
          <Bone tone="hero" className="h-14 w-44 rounded-full" />
        </div>
        {/* The Today screen's box: 330 px wide at 628:1332, less the 150 px it hangs below the card. */}
        <div className="flex min-w-0 flex-[1_1_340px] items-end justify-center px-6 pt-14">
          <Bone tone="hero" className="-mb-[150px] aspect-[628/1332] w-[330px] max-w-full rounded-[40px]" />
        </div>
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
