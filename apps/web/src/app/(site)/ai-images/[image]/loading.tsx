import { GrayBone, SkeletonRegion } from "../../../../components/shared/Skeleton";

/** Mirrors a single AI image: back link, then the centred image. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading image…" as="div" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <GrayBone className="mb-6 h-4 w-28" />
      <div className="flex justify-center">
        <GrayBone className="aspect-[2/3] max-h-[80vh] w-full max-w-md rounded-lg" />
      </div>
    </SkeletonRegion>
  );
}
