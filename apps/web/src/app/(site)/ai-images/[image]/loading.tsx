import { GrayBone, SkeletonRegion } from "../../../../components/shared/Skeleton";

/** Mirrors a single AI image: back link, then the centred 600 x 900 image (capped by the column and 80vh). */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading image…" as="div" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <GrayBone className="mb-6 h-4 w-28" />
      <div className="flex justify-center">
        <GrayBone className="aspect-[2/3] w-[min(600px,100%,calc(80vh*2/3))] rounded-lg" />
      </div>
    </SkeletonRegion>
  );
}
