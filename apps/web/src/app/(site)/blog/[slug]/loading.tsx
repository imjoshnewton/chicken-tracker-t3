import { GrayBone, ProseBone, SkeletonRegion } from "../../../../components/shared/Skeleton";

/** Mirrors a blog post: back link, title, date and tags, then the article body. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading post…" as="div" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <GrayBone className="mb-6 h-4 w-24" />
      <div className="mb-8">
        <div className="mb-4 flex flex-col gap-2">
          <GrayBone className="h-8 w-full sm:h-9" />
          <GrayBone className="h-8 w-2/3 sm:h-9" />
        </div>
        <GrayBone className="h-4 w-48" />
        <div className="mt-3 flex flex-wrap gap-2">
          {[0, 1, 2].map((i) => (
            <GrayBone key={i} className="h-6 w-16 rounded-full" />
          ))}
        </div>
      </div>
      <ProseBone lines={14} />
    </SkeletonRegion>
  );
}
