import type { ReactNode } from "react";

/**
 * Loading skeletons for the legacy app pages and the public site: neutral gray pulsing blocks in their own styling.
 * Both always render light (the legacy pages sit in the light island; the site has no dark appearance).
 * Bones are hidden from assistive tech; the region says "Loading …" once, in a status.
 */

/** One pulsing gray block. Size comes from `className`, and its radius too (4 px when it sets none). */
export function GrayBone({ className = "" }: { className?: string }) {
  const radius = /(^|\s)rounded/.test(className) ? "" : "rounded";
  return <div aria-hidden="true" className={`${radius} bg-gray-200 motion-safe:animate-pulse ${className}`} />;
}

/** The busy region, wrapped like the real page (`className`), with one visually hidden status. */
export function SkeletonRegion({
  label,
  className,
  as: Tag = "main",
  children,
}: {
  label: string;
  className?: string;
  as?: "main" | "div";
  children: ReactNode;
}) {
  return (
    <Tag aria-busy="true" className={className}>
      <p role="status" className="sr-only">
        {label}
      </p>
      {children}
    </Tag>
  );
}

const PROSE = ["w-full", "w-11/12", "w-full", "w-4/5", "w-full", "w-2/3"];

/** Paragraph-like lines (prose-lg body text). */
export function ProseBone({ lines = 6, className = "" }: { lines?: number; className?: string }) {
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {Array.from({ length: lines }, (_, i) => (
        <GrayBone key={i} className={`h-4 ${PROSE[i % PROSE.length]}`} />
      ))}
    </div>
  );
}

/** The simple site pages' heading: the h1 (text-3xl / sm:text-4xl) and the line under it. */
export function SiteHeadingBone({ title = "w-2/3", sub = "w-1/2", subClass = "mb-10" }: { title?: string; sub?: string; subClass?: string }) {
  return (
    <>
      <div className="mb-2 flex h-9 items-center sm:h-10">
        <GrayBone className={`h-7 sm:h-8 ${title}`} />
      </div>
      <div className={`flex h-7 items-center ${subClass}`}>
        <GrayBone className={`h-5 ${sub}`} />
      </div>
    </>
  );
}
