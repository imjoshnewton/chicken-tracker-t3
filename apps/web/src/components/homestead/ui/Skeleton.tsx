import type { ReactNode } from "react";
import { CARD_SHELL } from "./Card";
import { HOMESTEAD_MAIN } from "./Layout";

/**
 * Loading skeletons for the Homestead screens: pulsing placeholders shaped like each screen, so nothing jumps
 * when it arrives. Bones are hidden from assistive tech; the page says "Loading …" once, in a status.
 */

const TONE = {
  /** On the page and on cards: the sheet-handle colour, visible in Light and Dark. */
  surface: "bg-hs-handle/60",
  /** On the teal hero fill (it stays teal in both themes). */
  hero: "bg-hs-hero-inset",
} as const;

type Tone = keyof typeof TONE;

/** One pulsing block. Size comes from `className`, and its radius too (8 px when it sets none). */
export function Bone({ className = "", tone = "surface" }: { className?: string; tone?: Tone }) {
  const radius = /(^|\s)rounded/.test(className) ? "" : "rounded-lg";
  return <div aria-hidden="true" className={`${radius} motion-safe:animate-pulse ${TONE[tone]} ${className}`} />;
}

/** A line of text: `line` is the real line box's height class, the bar sits inside it at text height. */
export function TextBone({
  line,
  className = "",
  tone,
  center = false,
}: {
  line: string;
  className?: string;
  tone?: Tone;
  center?: boolean;
}) {
  return (
    <div aria-hidden="true" className={`flex min-w-0 max-w-full items-center ${center ? "justify-center" : ""} ${line}`}>
      <Bone tone={tone} className={`h-[60%] max-w-full rounded-md ${className}`} />
    </div>
  );
}

/** A screen's real h1, kept (visually hidden) while the screen shows its skeleton, so focus and the label still work. */
export type SkeletonHeading = { id: string; text: string };

/**
 * The busy screen: wrapped like the real one (`HOMESTEAD_MAIN` by default), with one visually hidden status.
 * Inside a screen, `heading` keeps its h1 (the route's loading.tsx has none).
 */
export function SkeletonPage({
  label,
  heading,
  className = HOMESTEAD_MAIN,
  children,
}: {
  label: string;
  heading?: SkeletonHeading;
  className?: string;
  children: ReactNode;
}) {
  return (
    <main aria-busy="true" aria-labelledby={heading?.id} className={className}>
      {heading ? (
        <h1 id={heading.id} data-page-title tabIndex={-1} className="sr-only">
          {heading.text}
        </h1>
      ) : null}
      <p role="status" className="sr-only">
        {label}
      </p>
      {children}
    </main>
  );
}

/** One section of a loaded screen still waiting: its skeleton, busy, with a visually hidden "Loading …" line. */
export function SkeletonSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div aria-busy="true" className="flex min-w-0 flex-col gap-5 *:flex-1">
      <p className="sr-only">{label}</p>
      {children}
    </div>
  );
}

/** The PageHeader's shape: optional subtitle line, the 36 px title, and its actions. Widths are classes. */
export function SkeletonHeader({
  subtitle,
  title,
  actions,
}: {
  subtitle?: string;
  title: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        {subtitle ? <TextBone line="h-5" className={subtitle} /> : null}
        <TextBone line="h-10" className={title} />
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

/** A 44 px pill button. */
export function PillBone({ className = "w-28" }: { className?: string }) {
  return <Bone className={`h-11 shrink-0 rounded-full ${className}`} />;
}

/** The Segmented control's outline with `count` label placeholders. */
export function SegmentedBone({ count }: { count: number }) {
  return (
    <div aria-hidden="true" className="inline-flex min-w-0 max-w-full flex-wrap rounded-full border border-hs-border bg-hs-surface p-[3px]">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex h-11 items-center px-4">
          <Bone className="h-3 w-8 rounded-md" />
        </div>
      ))}
    </div>
  );
}

/** A Card's shell with an optional title and meta (widths as classes). */
export function SkeletonCard({
  title,
  meta,
  className = "",
  children,
}: {
  title?: string;
  meta?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`${CARD_SHELL} ${className}`}>
      {title || meta ? (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {title ? <TextBone line="h-7" className={title} /> : null}
          {meta ? <TextBone line="h-5" className={meta} /> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** A chart's box at its real height. */
export function ChartBone({ height }: { height: number }) {
  return (
    <div className="min-w-0" style={{ height }}>
      <Bone className="h-full w-full rounded-2xl" />
    </div>
  );
}

const BAR_LABELS = ["w-28", "w-20", "w-24", "w-16"];

/** BarRow placeholders: a label line over an empty track. */
export function BarRowsBone({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-1.5">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <TextBone line="h-5" className={BAR_LABELS[i % BAR_LABELS.length]} />
            <TextBone line="h-5" className="w-8" />
          </div>
          <Bone className="h-2.5 rounded-[5px]" />
        </div>
      ))}
    </div>
  );
}

/** StatTile placeholders: the first is the teal hero tile, the rest plain. */
export function StatTilesBone({ count }: { count: number }) {
  return (
    <div className="flex min-w-0 flex-wrap gap-3">
      {Array.from({ length: count }, (_, i) => {
        const tone: Tone = i === 0 ? "hero" : "surface";
        return (
          <div
            key={i}
            className={`flex min-w-0 flex-[1_1_150px] flex-col gap-0.5 rounded-[20px] p-4 ${
              i === 0 ? "bg-hs-hero" : "border border-hs-border bg-hs-surface"
            }`}
          >
            <TextBone line="h-5" tone={tone} className="w-16" />
            <TextBone line="h-12" tone={tone} className="w-20" />
            <TextBone line="h-4" tone={tone} className="w-24" />
          </div>
        );
      })}
    </div>
  );
}

/** A teal strip of `count` label-over-value cells (Flock strip, History month strip); `className` sets the grid. */
export function HeroStripBone({
  count,
  className,
  cellClass = () => "",
  value = "h-7",
}: {
  count: number;
  className: string;
  cellClass?: (i: number) => string;
  value?: string;
}) {
  return (
    <div className={`grid min-w-0 rounded-[20px] bg-hs-hero py-3 ${className}`}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`flex min-w-0 flex-col items-center gap-0.5 px-2 ${cellClass(i)}`}>
          <TextBone line="h-4" tone="hero" className="w-14" center />
          <TextBone line={value} tone="hero" className="w-10" center />
        </div>
      ))}
    </div>
  );
}

/** A card of BarRows (eggs by breed, spending). */
export function BarCardSkeleton({ title = "w-24", meta = "w-20" }: { title?: string; meta?: string }) {
  return (
    <SkeletonCard title={title} meta={meta}>
      <BarRowsBone rows={3} />
    </SkeletonCard>
  );
}
