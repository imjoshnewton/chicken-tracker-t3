import { CardBone, IntroBone, SiteSkeleton } from "../../../components/site/SiteSkeleton";

/** Mirrors the blog index: intro, the newest post full width, then the grid. */
export default function Loading() {
  return (
    <SiteSkeleton label="Loading blog…" className="flex flex-col gap-8 pt-10">
      <IntroBone />
      <div className="flex flex-wrap gap-4">
        <CardBone className="basis-full" lines={2} />
        {[0, 1, 2].map((i) => (
          <CardBone key={i} lines={5} />
        ))}
      </div>
    </SiteSkeleton>
  );
}
