import { Bone } from "../homestead/ui/Skeleton";
import { SkeletonRegion } from "../shared/Skeleton";

/**
 * Loading skeletons for the public site, in the new page shapes. Bones use the Homestead tones, so they read in Light
 * and Dark. The layout's <main> is already there, so each region is a div.
 */

const COLUMN = "mx-auto w-full max-w-[1200px] px-[clamp(16px,2.5vw,32px)]";

export function SiteSkeleton({ label, className = "", children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <SkeletonRegion label={label} as="div" className={`${COLUMN} ${className}`}>
      {children}
    </SkeletonRegion>
  );
}

/** Label, H1 and lead line, as PageIntro draws them. */
export function IntroBone({ title = "w-2/3" }: { title?: string }) {
  return (
    <div className="flex max-w-[760px] flex-col gap-3.5">
      <Bone className="h-7 w-24 rounded-2xl" />
      <Bone className={`h-12 ${title}`} />
      <Bone className="h-6 w-4/5" />
    </div>
  );
}

const LINES = ["w-full", "w-11/12", "w-full", "w-4/5", "w-full", "w-2/3"];

/** Paragraph lines at the 18 px / 30 px body size. */
export function LinesBone({ lines = 6 }: { lines?: number }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: lines }, (_, i) => (
        <Bone key={i} className={`h-[18px] ${LINES[i % LINES.length]}`} />
      ))}
    </div>
  );
}

/** A bordered post or question card. */
export function CardBone({ className = "flex-[1_1_320px]", lines = 3 }: { className?: string; lines?: number }) {
  return (
    <div aria-hidden="true" className={`flex min-w-0 flex-col gap-3 rounded-3xl border border-hs-border bg-hs-surface p-6 ${className}`}>
      <Bone className="h-4 w-40" />
      <Bone className="h-7 w-3/4" />
      <LinesBone lines={lines} />
    </div>
  );
}
