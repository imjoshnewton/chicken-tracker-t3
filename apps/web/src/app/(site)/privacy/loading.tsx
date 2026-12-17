import { Bone } from "../../../components/homestead/ui/Skeleton";
import { IntroBone, LinesBone, SiteSkeleton } from "../../../components/site/SiteSkeleton";

/** Mirrors the privacy policy: intro, the On this page list, then the policy column. */
export default function Loading() {
  return (
    <SiteSkeleton label="Loading privacy policy…" className="flex flex-col gap-9 pt-10">
      <IntroBone title="w-1/2" />
      <div className="flex flex-wrap items-start gap-12">
        <Bone className="h-[400px] min-w-[200px] flex-[1_1_100%] rounded-3xl wide:flex-[0_1_240px]" />
        <div className="flex min-w-0 max-w-[720px] flex-[1_1_460px] flex-col gap-6">
          <LinesBone lines={3} />
          <Bone className="h-[120px] rounded-[20px]" />
          <Bone className="h-9 w-2/3" />
          <LinesBone lines={10} />
        </div>
      </div>
    </SiteSkeleton>
  );
}
