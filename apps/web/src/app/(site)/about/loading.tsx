import { Bone } from "../../../components/homestead/ui/Skeleton";
import { IntroBone, LinesBone, SiteSkeleton } from "../../../components/site/SiteSkeleton";

/** Mirrors the About page: intro and story on the left, the photo slot and facts strip on the right. */
export default function Loading() {
  return (
    <SiteSkeleton label="Loading about…" className="pt-10">
      <div className="flex flex-wrap items-start gap-14">
        <div className="flex min-w-0 flex-[1.5_1_460px] flex-col gap-[22px]">
          <IntroBone title="w-full" />
          <div className="max-w-[680px] pt-2">
            <LinesBone lines={14} />
          </div>
        </div>
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
          <Bone className="h-[420px] rounded-[28px]" />
          <Bone className="h-[100px] rounded-3xl" />
        </div>
      </div>
    </SiteSkeleton>
  );
}
