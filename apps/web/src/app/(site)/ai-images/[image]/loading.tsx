import { Bone } from "../../../../components/homestead/ui/Skeleton";
import { SiteSkeleton } from "../../../../components/site/SiteSkeleton";

/**
 * Mirrors a single AI image: back link, then the centred image. Every file is 51:91; the page's Image is the same
 * box, about 600 px wide, capped by the column and 80vh.
 */
export default function Loading() {
  return (
    <SiteSkeleton label="Loading image…" className="flex flex-col items-center gap-5 pt-6">
      <Bone className="h-6 w-36 self-start" />
      <Bone className="aspect-[51/91] w-[min(600px,100%,calc(80vh*51/91))] rounded-[28px]" />
      <Bone className="h-12 w-36 rounded-full" />
    </SiteSkeleton>
  );
}
