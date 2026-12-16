import { GrayBone, ProseBone, SiteHeadingBone, SkeletonRegion } from "../../../components/shared/Skeleton";

/** Mirrors the About page: heading, story text, the image block and the sign-up button. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading about…" as="div" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <SiteHeadingBone />
      <ProseBone lines={12} />
      <GrayBone className="mt-10 h-64 w-full rounded-lg" />
      <div className="mt-10 flex justify-center">
        <GrayBone className="h-10 w-40" />
      </div>
    </SkeletonRegion>
  );
}
