import { GrayBone, SiteHeadingBone, SkeletonRegion } from "../../../components/shared/Skeleton";

/** Mirrors the AI images gallery: heading and intro, then a grid of portrait thumbnails. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading images…" as="div" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <SiteHeadingBone title="w-1/3" subClass="mb-8" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <GrayBone key={i} className="aspect-[2/3] w-full rounded-lg" />
        ))}
      </div>
    </SkeletonRegion>
  );
}
