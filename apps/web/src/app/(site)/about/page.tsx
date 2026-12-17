import Link from "next/link";
import type { Metadata } from "next";

import { aboutSeo, pageMetadata } from "@lib/seo";

import { ChickenMark } from "../../../components/shell/ChickenMark";
import { HERO_CARD, PILL_ACTION, PageIntro, SiteSection } from "../../../components/site/SiteUi";
import { SIGN_UP_HREF } from "../../../lib/site/nav";

export const metadata: Metadata = pageMetadata(aboutSeo);

/** From the first and fourth paragraphs below. If those change, change these. */
const FACTS = [
  { value: "11", label: "chickens" },
  { value: "12", label: "acres" },
  { value: "1", label: "person" },
];

export default function AboutPage() {
  return (
    <SiteSection className="pt-10">
      <div className="flex flex-wrap items-start gap-14">
        <div className="flex min-w-0 flex-[1.5_1_460px] flex-col gap-[22px]">
          <PageIntro
            label="About"
            title="About FlockNerd, the egg tracker built by a chicken keeper"
            lead="FlockNerd is an egg and flock tracker for people who keep chickens, ducks, or quail at home. One chicken keeper makes it, and this page explains why."
          />
          <div className="flex max-w-[680px] flex-col gap-5 pt-2 text-lg leading-[30px]">
            <p>
              I&apos;m Josh. I live on 12 acres in rural Pennsylvania with my wife Apphia, our six kids (ages 3 to 16), a
              border collie named Teddy, and eleven chickens&nbsp;&mdash; a rooster of undetermined lineage, three Black
              Australorps, three Barred Rocks, two Bantams, and two that refuse to be categorized.
            </p>
            <p>
              I built FlockNerd because I wanted to track my flock&apos;s egg production and I was tired of doing it in
              spreadsheets. Turns out, daily egg counts are one of the first warning signs that something is
              wrong&nbsp;&mdash; a sudden drop can mean a health issue, stress, or predators in the area. I wanted
              something that made that data easy to log and easy to read.
            </p>
            <p>
              I originally built the app to teach myself a new web framework. Then I kept using it. Then I kept
              improving it. That was a few years ago, and I&apos;m still logging eggs every morning.
            </p>
            <p>
              FlockNerd is a one-person project. There&apos;s no company behind it, no investors, no marketing
              department. Just me, my chickens, and a belief that backyard flock keepers deserve a real
              tool&nbsp;&mdash; not another spreadsheet.
            </p>
            <p>If you keep chickens, ducks, or quail, I built this for people like us.</p>
            <p className="font-display text-2xl font-semibold text-hs-primary">&mdash; Josh</p>
          </div>
        </div>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-4" aria-label="FlockNerd in numbers">
          {/* Stands in for the photo of Josh and the flock until there is one. */}
          <div aria-hidden="true" className="flex h-[420px] items-center justify-center rounded-[28px] bg-hs-surface-muted">
            <span className="flex size-[200px] items-center justify-center rounded-full bg-hs-hero">
              <ChickenMark width={100} height={128} />
            </span>
          </div>
          <dl className={`${HERO_CARD} flex flex-wrap gap-2 px-3 py-5`}>
            {FACTS.map((fact) => (
              <div key={fact.label} className="flex flex-[1_1_80px] flex-col-reverse gap-0.5 text-center">
                <dt className="text-sm text-hs-hero-muted">{fact.label}</dt>
                <dd className="font-display text-[2.125rem] font-extrabold leading-[38px]">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>

      <div className={`mt-14 flex flex-wrap items-center justify-between gap-4 rounded-[28px] bg-hs-hero p-[clamp(24px,4vw,36px)] text-hs-hero-text`}>
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-[1.625rem] font-extrabold leading-8">Start tracking your flock</h2>
          <p className="text-base text-hs-hero-muted">It takes a couple of minutes to add your birds.</p>
        </div>
        <Link href={SIGN_UP_HREF} className={PILL_ACTION}>
          Start tracking
        </Link>
      </div>
    </SiteSection>
  );
}
