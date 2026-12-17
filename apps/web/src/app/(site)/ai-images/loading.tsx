import { Bone } from "../../../components/homestead/ui/Skeleton";
import { IntroBone, SiteSkeleton } from "../../../components/site/SiteSkeleton";

/** Mirrors the gallery: intro, then the grid of 51:91 tiles. */
export default function Loading() {
  return (
    <SiteSkeleton label="Loading images…" className="flex flex-col gap-8 pt-10">
      <IntroBone title="w-1/2" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
        {Array.from({ length: 8 }, (_, i) => (
          <Bone key={i} className="aspect-[51/91] w-full rounded-[20px]" />
        ))}
      </div>
    </SiteSkeleton>
  );
}
