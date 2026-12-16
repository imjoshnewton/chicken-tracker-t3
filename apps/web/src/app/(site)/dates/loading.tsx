import { GrayBone, SkeletonRegion } from "../../../components/shared/Skeleton";

/** Mirrors the date test page: a heading and a list of date pairs. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading dates…" className="mx-auto flex max-w-4xl flex-col">
      <GrayBone className="my-2 h-6 w-32" />
      <div className="flex flex-col gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-1">
            <GrayBone className="h-4 w-72 max-w-full" />
            <GrayBone className="h-4 w-40" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
