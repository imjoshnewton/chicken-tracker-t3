import Card from "./Card";
import { GrayBone, SkeletonRegion } from "./Skeleton";

/** The legacy logs and expenses pages: a card with the flock select, a column of row cards and pagination. */
export function PagedListSkeleton({ label }: { label: string }) {
  return (
    <SkeletonRegion label={label} className="p-0 lg:p-8 lg:px-[3.5vw]">
      <div className="shadow-xl">
        <Card className="pb-safe py-0 lg:pb-4 lg:pt-7">
          <GrayBone className="h-10 w-44" />
          <div className="mt-4 flex flex-col">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="mb-3 flex min-h-[50px] items-center gap-4 rounded border px-3 py-2 shadow">
                <div className="basis-1/3 md:basis-1/4">
                  <GrayBone className="h-4 w-24" />
                </div>
                <div className="basis-1/3 md:basis-1/6">
                  <GrayBone className="h-4 w-16" />
                </div>
                <div className="hidden basis-1/3 md:block">
                  <GrayBone className="h-4 w-32" />
                </div>
                <GrayBone className="ml-auto h-8 w-8" />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-center gap-2 md:justify-end">
            {[0, 1, 2, 3].map((i) => (
              <GrayBone key={i} className="h-8 w-8" />
            ))}
          </div>
        </Card>
      </div>
    </SkeletonRegion>
  );
}
