import { Bone } from "../../../../components/homestead/ui/Skeleton";
import { LinesBone, SiteSkeleton } from "../../../../components/site/SiteSkeleton";

/** Mirrors a blog post: back link, tags, title, date line, hero image, then the body. */
export default function Loading() {
  return (
    <SiteSkeleton label="Loading post…" className="pt-10">
      <div className="mx-auto flex max-w-[720px] flex-col gap-5">
        <Bone className="h-6 w-24" />
        <div className="flex gap-2">
          {[0, 1, 2].map((i) => (
            <Bone key={i} className="h-7 w-28 rounded-[14px]" />
          ))}
        </div>
        <Bone className="h-12 w-full" />
        <Bone className="h-12 w-2/3" />
        <Bone className="h-4 w-56" />
        <Bone className="aspect-[16/9] w-full rounded-[28px]" />
        <LinesBone lines={12} />
      </div>
    </SiteSkeleton>
  );
}
