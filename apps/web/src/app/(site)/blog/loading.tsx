import { GrayBone, SiteHeadingBone, SkeletonRegion } from "../../../components/shared/Skeleton";

/** Mirrors the blog index: heading and intro, then a column of post cards. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading blog…" as="div" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <SiteHeadingBone title="w-1/3" subClass="mb-8" />
      <div className="space-y-8">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <GrayBone className="mb-3 h-6 w-2/3 sm:h-7" />
            <GrayBone className="mb-4 h-4 w-40" />
            <GrayBone className="mb-2 h-4 w-full" />
            <GrayBone className="mb-5 h-4 w-4/5" />
            <div className="flex flex-wrap gap-2">
              {[0, 1, 2].map((j) => (
                <GrayBone key={j} className="h-6 w-16 rounded-full" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
