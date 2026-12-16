import { GrayBone, ProseBone, SkeletonRegion } from "../../components/shared/Skeleton";

/** Mirrors the home page: the full-width hero (logo, headline, intro, button), then the first feature band. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading home page…" className="flex min-h-screen flex-col items-center p-0">
      <div className="relative flex h-auto w-full flex-col items-center justify-center bg-gray-300 py-36 motion-safe:animate-pulse lg:h-[75vh]">
        <div aria-hidden="true" className="flex w-full max-w-5xl flex-col items-center px-3">
          <div className="h-[75px] w-[75px] rounded-full bg-gray-400/60" />
          <div className="mb-6 mt-2 h-9 w-4/5 rounded bg-gray-400/60 lg:h-[3.75rem]" />
          <div className="mb-4 flex w-full max-w-3xl flex-col items-center gap-2">
            <div className="h-4 w-full rounded bg-gray-400/60" />
            <div className="h-4 w-11/12 rounded bg-gray-400/60" />
            <div className="h-4 w-2/3 rounded bg-gray-400/60" />
          </div>
          <div className="h-10 w-36 rounded bg-gray-400/60" />
        </div>
      </div>
      <div className="flex w-full flex-col items-center justify-center bg-[#fcf2ec] py-14">
        <div className="flex w-full max-w-5xl flex-wrap items-center justify-center gap-8 px-8 lg:flex-nowrap lg:gap-14">
          <div className="flex flex-auto gap-1 md:basis-2/5">
            <GrayBone className="aspect-[9/16] flex-1" />
            <GrayBone className="aspect-[9/16] flex-1" />
          </div>
          <div className="flex flex-1 flex-col md:basis-3/5">
            <GrayBone className="mb-4 h-9 w-2/3" />
            <ProseBone lines={5} />
            <GrayBone className="mt-6 h-10 w-36" />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}
