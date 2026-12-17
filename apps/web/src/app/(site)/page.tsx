import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import type { Metadata } from "next";

import { getAllPosts } from "@lib/blog";
import { homeSeo, pageMetadata, softwareApplicationJsonLd } from "@lib/seo";

import { ChickenMark } from "../../components/shell/ChickenMark";
import {
  ArrowLink,
  CheckList,
  Eyebrow,
  HERO_ACTION,
  HERO_SECONDARY,
  PILL_PRIMARY,
  PILL_SURFACE,
  PostCard,
  SITE_CARD,
  SectionHeading,
  SiteSection,
} from "../../components/site/SiteUi";
import { APP_HREF, APP_STORE_URL, SIGN_UP_HREF } from "../../lib/site/nav";
import ipadTrends from "../../../public/site/app-ipad-trends.webp";
import iphoneFlock from "../../../public/site/app-iphone-flock.webp";
import iphoneHistory from "../../../public/site/app-iphone-history.webp";
import iphoneToday from "../../../public/site/app-iphone-today.webp";
import iphoneTrends from "../../../public/site/app-iphone-trends.webp";

export const metadata: Metadata = pageMetadata(homeSeo);

/** Heights of the decorative bars behind the hero, rising left to right (from the mockup, out of 540). */
const HERO_BARS = [
  39, 42, 34, 38, 35, 33, 50, 51, 56, 68, 58, 70, 87, 93, 128, 139, 144, 173,
  176, 206, 255, 273, 320, 350, 359, 417,
];

const EGG_PATH =
  "M50 2C76 2 96 44 96 78c0 30-20 50-46 50S4 108 4 78C4 44 24 2 50 2Z";

function HeroBackdrop() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 1136 520"
      preserveAspectRatio="xMaxYMax slice"
      className="absolute inset-0 size-full fill-hs-hero-strip"
    >
      {HERO_BARS.map((h, i) => (
        <rect
          key={i}
          x={Math.round(i * 44.08)}
          y={540 - h}
          width="34"
          height={h}
          rx="6"
        />
      ))}
    </svg>
  );
}

function Hero() {
  return (
    <SiteSection className="pt-2">
      <div className="relative flex flex-wrap items-stretch overflow-hidden rounded-[36px] bg-hs-hero text-hs-hero-text">
        <HeroBackdrop />
        <div className="relative flex min-w-0 flex-[1.25_1_420px] flex-col justify-center gap-[22px] py-[clamp(36px,5vw,64px)] pl-[clamp(24px,4.4vw,56px)] pr-6">
          <Eyebrow tone="hero">For chickens, ducks and quail</Eyebrow>
          <h1 className="font-display text-[clamp(38px,8vw,64px)] font-extrabold leading-[1.04] tracking-[-0.02em]">
            Chicken egg tracker for{" "}
            <span className="text-hs-action">backyard flocks</span>
          </h1>
          <p className="max-w-[560px] text-lg leading-[29px] text-hs-hero-muted">
            FlockNerd is an egg tracker for people who keep chickens, ducks, or
            quail at home. Log each day&apos;s eggs, record feed and other
            costs, keep a profile for each breed in your flock, and see which
            coop chores are due today. Your counts turn into trends, so a drop
            in laying shows up early instead of getting lost in a spreadsheet.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link href={SIGN_UP_HREF} className={HERO_ACTION}>
              Start tracking
            </Link>
            {APP_STORE_URL ? (
              <a href={APP_STORE_URL} className={HERO_SECONDARY}>
                Get the iPhone app
              </a>
            ) : null}
          </div>
          <p className="text-sm text-hs-hero-muted">
            On iPhone, iPad and the web
          </p>
        </div>
        <div className="relative flex min-w-0 flex-[1_1_340px] items-end justify-center px-6 pt-14">
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 100 130"
            className="absolute left-1/2 top-10 -ml-[230px] w-[460px] fill-hs-hero-strip"
          >
            <path d={EGG_PATH} />
          </svg>
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 100 130"
            className="absolute left-1/2 top-24 ml-[150px] w-[84px] rotate-[16deg] fill-hs-action"
          >
            <path d={EGG_PATH} />
          </svg>
          <Image
            src={iphoneToday}
            alt="FlockNerd's Today screen: 8 eggs ready to log, yesterday's count, the 7-day average and the day's target"
            width={330}
            sizes="330px"
            priority
            className="relative -mb-[150px] block h-auto w-[330px] max-w-full"
          />
        </div>
      </div>
    </SiteSection>
  );
}

type Feature = {
  label: string;
  heading: string;
  sentence: string;
  points: string[];
  image: StaticImageData;
  alt: string;
  panel: string;
  /** Text after the screen on wide screens. */
  flip?: boolean;
};

const FEATURES: Feature[] = [
  {
    label: "Trends",
    heading: "Spot a drop in laying early",
    sentence:
      "Every breed has a target that follows the season, so a slow winter reads as normal and a real drop stands out.",
    points: [
      "Eggs a day against the target, over a week, a month or a year",
      "Lay rate and eggs a day for each breed",
      "The best day in the range, picked out",
    ],
    image: iphoneTrends,
    alt: "The Trends screen with a 30-day egg chart and a target line",
    panel: "bg-hs-surface-muted",
  },
  {
    label: "Costs",
    heading: "Know what your eggs cost",
    sentence:
      "Record feed, bedding and supplies as you buy them. FlockNerd works out what a dozen costs you.",
    points: [
      "Cost per dozen for any range",
      "Spending by category, month by month",
      "Eggs and expenses together in one history",
    ],
    image: iphoneHistory,
    alt: "The History screen listing expenses with the month's cost per dozen",
    panel: "bg-hs-warm-muted",
    flip: true,
  },
  {
    label: "Your flock",
    heading: "Every breed in one place",
    sentence:
      "Keep a profile for each breed, with how many hens you have and what they typically lay. Chores for the coop live alongside.",
    points: [
      "Hens, lay rate and eggs a day for each breed",
      "One-off and recurring coop chores",
      "A target for the day worked out from your own birds",
    ],
    image: iphoneFlock,
    alt: "The Flock screen listing four breeds and two recurring chores",
    panel: "bg-hs-surface-muted",
  },
];

function FeatureRow({ feature }: { feature: Feature }) {
  return (
    <SiteSection className="mt-[72px]">
      <div className="flex flex-wrap items-center gap-14">
        <div
          className={`flex min-w-0 flex-[1.1_1_380px] flex-col gap-4 ${feature.flip ? "wide:order-1" : ""}`}
        >
          <Eyebrow>{feature.label}</Eyebrow>
          <SectionHeading>{feature.heading}</SectionHeading>
          <p className="text-lg leading-[29px]">{feature.sentence}</p>
          <CheckList items={feature.points} />
        </div>
        <div className="flex min-w-0 flex-[1_1_320px] justify-center">
          <div
            className={`flex h-[520px] w-full max-w-[440px] justify-center overflow-hidden rounded-[36px] px-6 pt-10 ${feature.panel}`}
          >
            <Image
              src={feature.image}
              alt={feature.alt}
              width={300}
              sizes="300px"
              className="block h-auto w-[300px] max-w-full self-start"
            />
          </div>
        </div>
      </div>
    </SiteSection>
  );
}

function IconBadge({ d }: { d: string }) {
  return (
    <span className="flex size-11 items-center justify-center rounded-full bg-hs-surface-muted text-hs-primary">
      <svg
        aria-hidden="true"
        focusable="false"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={d} />
      </svg>
    </span>
  );
}

const SMALL_CARDS = [
  {
    icon: "M12 3c-3.500 0-7 5.200-7 10a7 7 0 0014 0c0-4.800-3.500-10-7-10z",
    title: "Log in a tap",
    body: "The day's count is waiting when you open the app. Adjust it and tap Log.",
  },
  {
    icon: "M5 12l5 5 9-10",
    title: "Chores on Today",
    body: "Whatever is due shows up under the count, so nothing gets missed.",
  },
  {
    icon: "M5 20V10M12 20V4M19 20v-7",
    title: "Every month, summed up",
    body: "Eggs, best day, spending and cost per dozen on one page you can share.",
  },
];

function SmallCards() {
  return (
    <SiteSection className="mt-[72px] flex flex-col gap-6">
      <SectionHeading size="md">Small things that add up</SectionHeading>
      <div className="flex flex-wrap gap-4">
        {SMALL_CARDS.map((card) => (
          <div
            key={card.title}
            className={`${SITE_CARD} flex min-w-0 flex-[1_1_260px] flex-col gap-2.5 p-6`}
          >
            <IconBadge d={card.icon} />
            <h3 className="font-display text-[1.375rem] font-extrabold leading-7 text-hs-primary">
              {card.title}
            </h3>
            <p className="text-base leading-[25px]">{card.body}</p>
          </div>
        ))}
      </div>
    </SiteSection>
  );
}

function Devices() {
  return (
    <SiteSection className="mt-[72px]">
      <div className="flex flex-wrap items-center gap-10 overflow-hidden rounded-[36px] bg-hs-surface-muted px-[clamp(28px,4vw,48px)] pt-[clamp(28px,4vw,48px)]">
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 pb-12">
          <Eyebrow tone="surface">iPhone, iPad and web</Eyebrow>
          <SectionHeading>At the coop and at the desk</SectionHeading>
          <p className="text-lg leading-[29px]">
            Log from your phone in the run, then read the month on a bigger
            screen. Sign in with the same account and everything stays in sync.
          </p>
          <div className="flex flex-wrap gap-3">
            {APP_STORE_URL ? (
              <a href={APP_STORE_URL} className={PILL_PRIMARY}>
                Get the iPhone app
              </a>
            ) : null}
            <Link
              href={APP_HREF}
              className={APP_STORE_URL ? PILL_SURFACE : PILL_PRIMARY}
            >
              Open the web app
            </Link>
          </div>
        </div>
        <div className="max-h-[440px] min-w-0 flex-[1.3_1_300px] overflow-hidden">
          <Image
            src={ipadTrends}
            alt="FlockNerd Trends on iPad, with a sidebar and a 30-day chart"
            sizes="(max-width: 700px) 100vw, 620px"
            className="mx-auto block h-auto w-full max-w-[620px]"
          />
        </div>
      </div>
    </SiteSection>
  );
}

function FromTheKeeper() {
  return (
    <SiteSection className="mt-[72px]">
      <div
        className={`${SITE_CARD} flex flex-wrap items-center gap-10 p-[clamp(28px,4vw,48px)]`}
      >
        {/* Stands in for the photo of Josh and the flock until there is one. */}
        <div
          aria-hidden="true"
          className="flex size-[200px] shrink-0 items-center justify-center rounded-full bg-hs-hero"
        >
          <ChickenMark width={100} height={128} />
        </div>
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-3.5">
          <Eyebrow>Built by a chicken keeper</Eyebrow>
          <figure className="flex flex-col gap-3.5">
            <blockquote className="font-display text-[clamp(22px,3.4vw,28px)] font-semibold leading-[1.36] text-hs-primary">
              “I built FlockNerd because I wanted to track my flock&apos;s egg
              production and I was tired of doing it in spreadsheets.”
            </blockquote>
            <figcaption className="text-base text-hs-text-muted">
              Josh, eleven chickens, rural Pennsylvania
            </figcaption>
          </figure>
          <ArrowLink href="/about">Read the story</ArrowLink>
        </div>
      </div>
    </SiteSection>
  );
}

function FromTheBlog() {
  const posts = getAllPosts().slice(0, 3);
  if (posts.length === 0) return null;
  return (
    <SiteSection className="mt-[72px] flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <SectionHeading size="md">From the blog</SectionHeading>
        <ArrowLink href="/blog">All posts</ArrowLink>
      </div>
      <div className="flex flex-wrap gap-4">
        {posts.map((post) => (
          <PostCard key={post.slug} post={post} />
        ))}
      </div>
    </SiteSection>
  );
}

function ClosingBand() {
  return (
    <SiteSection className="mt-[72px]">
      <div className="flex flex-wrap items-center justify-between gap-6 rounded-[36px] bg-hs-hero p-[clamp(28px,4vw,48px)] text-hs-hero-text">
        <div className="flex max-w-[620px] flex-col gap-2">
          <h2 className="font-display text-[clamp(30px,5vw,40px)] font-extrabold leading-[1.15]">
            Start with today&apos;s eggs
          </h2>
          <p className="text-lg leading-[27px] text-hs-hero-muted">
            Set up your flock in a couple of minutes, then log your first count.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={SIGN_UP_HREF} className={HERO_ACTION}>
            Start tracking
          </Link>
          {APP_STORE_URL ? (
            <a href={APP_STORE_URL} className={HERO_SECONDARY}>
              Get the iPhone app
            </a>
          ) : null}
        </div>
      </div>
    </SiteSection>
  );
}

export default function Home() {
  return (
    <div className="pb-2">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(softwareApplicationJsonLd),
        }}
      />
      <Hero />
      {/* Room for the Today screen hanging out of the hero. */}
      <div className="h-[60px]" />
      {FEATURES.map((feature) => (
        <FeatureRow key={feature.label} feature={feature} />
      ))}
      <SmallCards />
      <Devices />
      <FromTheKeeper />
      <FromTheBlog />
      <ClosingBand />
    </div>
  );
}
