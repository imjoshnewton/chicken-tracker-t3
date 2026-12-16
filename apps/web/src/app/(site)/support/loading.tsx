import { ProseBone, SiteHeadingBone, SkeletonRegion } from "../../../components/shared/Skeleton";

/** Mirrors the support page: heading, intro line, then the help text. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading support…" as="div" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <SiteHeadingBone />
      <ProseBone lines={10} />
    </SkeletonRegion>
  );
}
