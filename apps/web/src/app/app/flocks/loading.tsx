import Card from "../../../components/shared/Card";
import { GrayBone, SkeletonRegion } from "../../../components/shared/Skeleton";

/** Mirrors the legacy flock list: Add New Flock on the right, then a grid of flock cards. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading flocks…" className="flex flex-col gap-4">
      <div className="flex items-center justify-end">
        <GrayBone className="mb-1 mt-4 h-10 w-full md:w-1/3 lg:w-1/4 xl:w-44" />
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-full w-full shadow md:flex">
            <Card className="w-full">
              <GrayBone className="mb-4 h-5 w-12" />
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
                <GrayBone className="size-[150px] shrink-0 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <GrayBone className="h-6 w-32" />
                  <GrayBone className="h-4 w-full" />
                  <GrayBone className="mt-2 h-4 w-20" />
                </div>
              </div>
            </Card>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
