import { ProseBone, SiteHeadingBone, SkeletonRegion } from "../../../components/shared/Skeleton";

/** Mirrors the privacy policy: heading, effective date, then the policy text. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading privacy policy…" as="div" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <SiteHeadingBone sub="w-1/3" />
      <ProseBone lines={18} />
    </SkeletonRegion>
  );
}
