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
export function PostCard({
  post,
  headingLevel = "h3",
  featured = false,
}: {
  post: BlogPost;
  headingLevel?: "h2" | "h3";
  /** The newest post on the blog index: full width, bigger title. */
  featured?: boolean;
}) {
  const Heading = headingLevel;
  const size = featured ? "basis-full p-8" : "flex-[1_1_320px] p-6";
  const titleSize = featured ? "text-[1.875rem] leading-9" : "text-[1.375rem] leading-7";
  return (
    <article className={`${SITE_CARD} flex min-w-0 grow flex-col gap-2.5 ${size}`}>
      <p className="text-sm text-hs-text-muted">
        <time dateTime={post.date}>{formatPostDate(post.date)}</time> · {post.readingTime}
      </p>
      <Heading className={`font-display font-extrabold text-hs-primary ${titleSize}`}>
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

/** The top of an inner page: label, H1 and the lead line. */
export function PageIntro({ label, title, lead }: { label: string; title: string; lead: React.ReactNode }) {
  return (
    <div className="flex max-w-[760px] flex-col gap-3.5">
      <Eyebrow>{label}</Eyebrow>
      <h1 className="font-display text-[clamp(34px,6vw,48px)] font-extrabold leading-[1.12] tracking-[-0.015em] text-hs-primary">
        {title}
      </h1>
      <p className="text-xl font-medium leading-[31px] text-hs-text-accent">{lead}</p>
    </div>
  );
}

/** A teal card: hero fill in both themes. */
export const HERO_CARD = "rounded-3xl bg-hs-hero text-hs-hero-text";

/**
 * Long-form text (the privacy policy, blog posts): the Typography plugin restyled to the Homestead faces and tokens.
 * Links are underlined so they read as links without colour alone.
 */
export const SITE_PROSE = [
  // dark:prose-invert covers the elements not restyled below (em, code, tables) in Dark.
  "prose prose-lg max-w-none text-hs-text dark:prose-invert",
  "prose-p:text-hs-text prose-li:text-hs-text prose-strong:text-hs-text prose-li:marker:text-hs-sage",
  "prose-headings:font-display prose-headings:text-hs-primary prose-headings:scroll-mt-6",
  "prose-h2:mb-3 prose-h2:mt-10 prose-h2:text-[1.875rem] prose-h2:font-extrabold prose-h2:leading-9",
  "prose-h3:mb-2 prose-h3:mt-6 prose-h3:text-[1.375rem] prose-h3:font-semibold prose-h3:leading-7",
  "prose-a:rounded prose-a:font-semibold prose-a:text-hs-primary prose-a:underline-offset-2 hover:prose-a:text-hs-text",
  // State variant first, so :focus-visible lands on the link, not the wrapper.
  "focus-visible:prose-a:outline focus-visible:prose-a:outline-2 focus-visible:prose-a:outline-offset-2 focus-visible:prose-a:outline-hs-primary",
  // Quotes and tips sit in a tinted card, without the plugin's quote marks.
  "prose-blockquote:rounded-[20px] prose-blockquote:border-0 prose-blockquote:bg-hs-surface-muted prose-blockquote:px-6 prose-blockquote:py-5",
  "prose-blockquote:font-display prose-blockquote:text-[1.375rem] prose-blockquote:font-semibold prose-blockquote:not-italic prose-blockquote:leading-8 prose-blockquote:text-hs-primary",
  "[&_blockquote_p]:my-0 [&_blockquote_p]:text-hs-primary [&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none",
  "prose-hr:border-hs-divider prose-img:rounded-3xl",
].join(" ");

/** A teal pill inside a teal card would vanish; this is the yellow one at 48 px. */
export const PILL_ACTION = `${PILL} bg-hs-action text-hs-on-action hover:bg-hs-action/90 ${FOCUS_RING_ON_HERO} ${COLOR_TRANSITION}`;

/** The teal sign-up band at the end of About, the blog and posts. */
export function SignUpBand({ title, line, href }: { title: string; line?: string; href: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] bg-hs-hero p-[clamp(24px,4vw,36px)] text-hs-hero-text">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-[1.625rem] font-extrabold leading-8">{title}</h2>
        {line ? <p className="text-base text-hs-hero-muted">{line}</p> : null}
      </div>
      <Link href={href} className={PILL_ACTION}>
        Start tracking
      </Link>
    </div>
  );
}
