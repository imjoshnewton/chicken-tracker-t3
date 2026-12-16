import { GrayBone, SkeletonRegion } from "../../../../components/shared/Skeleton";

/**
 * Mirrors a single AI image: back link, then the centred image. Every file is 51:91 (1632 x 2912 and its
 * multiples); the page's Image renders at its intrinsic ratio, about 600 px wide, capped by the column and 80vh.
 */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading image…" as="div" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <GrayBone className="mb-6 h-4 w-28" />
      <div className="flex justify-center">
        <GrayBone className="aspect-[51/91] w-[min(600px,100%,calc(80vh*51/91))] rounded-lg" />
      </div>
    </SkeletonRegion>
  );
}
