import Card from "../../../../../components/shared/Card";
import { GrayBone, SkeletonRegion } from "../../../../../components/shared/Skeleton";

/** Mirrors the breeding planner demo: heading, the note, then the planner card with tabs, search and bird cards. */
export default function Loading() {
  return (
    <SkeletonRegion label="Loading breeding planner…" as="div" className="container mx-auto px-4 py-6">
      <GrayBone className="mb-6 h-8 w-80 max-w-full" />
      <GrayBone className="mb-6 h-16 w-full rounded-lg" />
      <Card>
        <GrayBone className="mb-4 h-5 w-56" />
        <div className="mb-6 flex gap-8 border-b border-stone-200 pb-3 dark:border-stone-700">
          {[0, 1, 2].map((i) => (
            <GrayBone key={i} className="h-5 w-24" />
          ))}
        </div>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <GrayBone className="h-10 flex-1 rounded-md" />
          <GrayBone className="h-10 w-24 rounded-md" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <GrayBone key={i} className="h-40 rounded-lg" />
          ))}
        </div>
      </Card>
    </SkeletonRegion>
  );
}
