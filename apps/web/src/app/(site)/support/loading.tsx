import { Bone } from "../../../components/homestead/ui/Skeleton";
import { CardBone, IntroBone, SiteSkeleton } from "../../../components/site/SiteSkeleton";

/** Mirrors the Support page: intro, question cards on the left, Contact and Privacy cards on the right. */
export default function Loading() {
  return (
    <SiteSkeleton label="Loading support…" className="flex flex-col gap-9 pt-10">
      <IntroBone title="w-1/2" />
      <div className="flex flex-wrap items-start gap-8">
        <div className="flex min-w-0 flex-[1.7_1_460px] flex-col gap-3.5">
          <Bone className="h-8 w-64" />
          {[0, 1, 2, 3].map((i) => (
            <CardBone key={i} className="w-full" lines={2} />
          ))}
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <Bone className="h-[200px] rounded-3xl" />
          <Bone className="h-[150px] rounded-3xl" />
        </div>
      </div>
    </SiteSkeleton>
  );
}
