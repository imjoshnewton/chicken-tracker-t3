import Card from "../../../../../components/shared/Card";
import { GrayBone, SkeletonRegion } from "../../../../../components/shared/Skeleton";

/** Mirrors the legacy Edit Flock card: image and upload, name, description, type, then the footer buttons. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading flock…" className="h-full p-0 lg:h-auto lg:p-8 lg:px-[3.5vw]">
      <Card className="pb-safe h-full !pl-0 !pr-0 lg:h-auto lg:pb-0 lg:pt-4">
        <GrayBone className="ml-8 h-5 w-24" />
        <div className="flex flex-auto flex-col">
          <div className="flex w-full flex-col gap-4 p-4 lg:px-8 lg:pb-8 lg:pt-6">
            <div>
              <GrayBone className="size-[100px] rounded-full" />
              <GrayBone className="mt-3 h-10 w-36" />
              <GrayBone className="mt-1 h-4 w-56" />
            </div>
            <GrayBone className="h-10 w-full" />
            <GrayBone className="h-10 w-full" />
            <GrayBone className="h-6 w-28" />
          </div>
          <div className="mt-auto flex items-center justify-end gap-2 border-t p-3 lg:p-6">
            <GrayBone className="mr-auto h-11 w-11" />
            <GrayBone className="h-10 w-20" />
            <GrayBone className="h-10 w-16" />
          </div>
        </div>
      </Card>
    </SkeletonRegion>
  );
}
