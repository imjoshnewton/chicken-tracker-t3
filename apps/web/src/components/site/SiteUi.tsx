import Link from "next/link";


import type { BlogPost } from "@lib/blog";

import { formatPostDate } from "../../lib/site/posts";
import { COLOR_TRANSITION, FOCUS_RING, FOCUS_RING_ON_HERO } from "../shell/NavPill";

/** A page section: the 1200 px column with the site's side padding. */
export function SiteSection({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`mx-auto w-full max-w-[1200px] px-[clamp(16px,2.5vw,32px)] ${className}`}>{children}</section>
  );
}

/** The small uppercase label above a heading. `tone` picks the ground it sits on. */
export function Eyebrow({ children, tone = "tint" }: { children: React.ReactNode; tone?: "tint" | "surface" | "hero" }) {
  const ground =
    tone === "hero" ? "bg-hs-hero-inset text-hs-hero-text" : tone === "surface" ? "bg-hs-surface text-hs-primary" : "bg-hs-surface-muted text-hs-primary";
  return (
    <p className={`self-start rounded-2xl px-3.5 py-1.5 text-[0.8125rem] font-semibold uppercase tracking-[0.12em] ${ground}`}>
      {children}
    </p>
  );
}

/** Section heading (H2) in the display face. */
export function SectionHeading({ children, size = "lg", className = "" }: { children: React.ReactNode; size?: "lg" | "md"; className?: string }) {
  const scale = size === "lg" ? "text-[clamp(30px,5vw,40px)]" : "text-[clamp(22px,5vw,32px)]";
  return (
    <h2 className={`font-display font-extrabold leading-[1.15] tracking-[-0.01em] text-hs-primary ${scale} ${className}`}>
      {children}
    </h2>
  );
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" focusable="false" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

/** A list with a small check badge on each item. */
export function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-3">
          <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-hs-surface-muted text-hs-primary">
            <CheckIcon />
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function ArrowIcon() {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** A text link with an arrow: "Read the story", "All posts". */
export function ArrowLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`inline-flex h-11 items-center gap-1.5 self-start rounded-lg text-base font-semibold text-hs-primary hover:text-hs-text ${FOCUS_RING} ${COLOR_TRANSITION}`}
    >
      {children}
      <ArrowIcon />
    </Link>
  );
}

const BIG_PILL = "inline-flex h-14 items-center justify-center whitespace-nowrap rounded-full px-7 text-[1.0625rem] font-semibold";

/** 56 px pills on the teal hero and the closing band. */
export const HERO_ACTION = `${BIG_PILL} bg-hs-action text-hs-on-action hover:bg-hs-action/90 ${FOCUS_RING_ON_HERO} ${COLOR_TRANSITION}`;
export const HERO_SECONDARY = `${BIG_PILL} bg-hs-hero-inset text-hs-hero-text hover:bg-hs-hero-strip ${FOCUS_RING_ON_HERO} ${COLOR_TRANSITION}`;

const PILL = "inline-flex h-12 items-center justify-center whitespace-nowrap rounded-full px-[22px] text-[0.9375rem] font-semibold";
export const PILL_PRIMARY = `${PILL} bg-hs-primary text-hs-on-primary hover:bg-hs-primary/90 ${FOCUS_RING} ${COLOR_TRANSITION}`;
export const PILL_SURFACE = `${PILL} border border-hs-border bg-hs-surface text-hs-primary hover:bg-hs-bg ${FOCUS_RING} ${COLOR_TRANSITION}`;

/** White card with the border and no shadow. */
export const SITE_CARD = "rounded-3xl border border-hs-border bg-hs-surface";

/** A blog post card: date and reading time, title (the link), summary and tags. */
export function PostCard({ post, headingLevel = "h3" }: { post: BlogPost; headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel;
  return (
    <article className={`${SITE_CARD} flex min-w-0 flex-[1_1_320px] flex-col gap-2.5 p-6`}>
      <p className="text-sm text-hs-text-muted">
        <time dateTime={post.date}>{formatPostDate(post.date)}</time> · {post.readingTime}
      </p>
      <Heading className="font-display text-[1.375rem] font-extrabold leading-7 text-hs-primary">
        <Link href={`/blog/${post.slug}`} className={`rounded hover:underline ${FOCUS_RING}`}>
          {post.title}
        </Link>
      </Heading>
      <p className="text-base leading-[25px] text-hs-text">{post.summary}</p>
      {post.tags.length > 0 ? (
        <ul className="flex flex-wrap gap-2 pt-1" aria-label="Tags">
          {post.tags.map((tag) => (
            <li key={tag} className="rounded-[14px] bg-hs-surface-muted px-3 py-1 text-[0.8125rem] font-semibold text-hs-primary">
              {tag}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
