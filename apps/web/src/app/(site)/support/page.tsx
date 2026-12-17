import Link from "next/link";
import type { Metadata } from "next";

import { pageMetadata, SUPPORT_EMAIL, supportSeo } from "@lib/seo";

import { HERO_CARD, PILL_ACTION, PageIntro, SITE_CARD, SiteSection } from "../../../components/site/SiteUi";

export const metadata: Metadata = pageMetadata(supportSeo);

/** Underlined links inside answers. */
const LINK = "rounded font-semibold text-hs-primary underline underline-offset-2 hover:text-hs-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hs-primary";

const QUESTIONS: { q: string; a: React.ReactNode }[] = [
  {
    q: "Why is my egg target lower in winter?",
    a: (
      <>
        Hens lay less when the days are short. FlockNerd sets each day&apos;s target from your
        breeds&apos; typical eggs per year and the daylight where your flock lives, so a slow winter
        reads as normal. Add your ZIP code under <strong>Edit flock</strong> for a target that
        matches your area. Without one, FlockNerd uses a general US season.
      </>
    ),
  },
  {
    q: "How do I change a breed's typical eggs per year?",
    a: (
      <>
        Open your flock, tap the breed, and edit <strong>Typical eggs per year</strong>. You can
        enter a single number or a range like 250&ndash;300.
      </>
    ),
  },
  {
    q: "Can I use FlockNerd on my computer too?",
    a: (
      <>
        Yes. Sign in at{" "}
        <Link href="/auth/sign-in" className={LINK}>
          flocknerd.com
        </Link>{" "}
        with the same account you use in the app, and everything stays in sync.
      </>
    ),
  },
  {
    q: "How do I delete my account?",
    a: (
      <>
        In the FlockNerd app on iPhone or iPad, open <strong>Settings</strong> and choose{" "}
        <strong>Delete account</strong>. If you only use the website, email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className={LINK}>
          {SUPPORT_EMAIL}
        </a>{" "}
        from your account&apos;s email address. This deletes your account, your flocks and everything in
        them, and your photos. It can&apos;t be undone. See the{" "}
        <Link href="/privacy" className={LINK}>
          privacy policy
        </Link>{" "}
        for the details.
      </>
    ),
  },
];

export default function SupportPage() {
  return (
    <SiteSection className="flex flex-col gap-9 pt-10">
      <PageIntro
        label="Support"
        title="Help and support"
        lead="FlockNerd is made by one chicken keeper. Questions, bugs and ideas all go to the same place."
      />
      <div className="flex flex-wrap items-start gap-8">
        <div className="flex min-w-0 flex-[1.7_1_460px] flex-col gap-3.5">
          <h2 className="font-display text-[clamp(20px,5vw,30px)] font-extrabold leading-[1.15] tracking-[-0.01em] text-hs-primary">
            Common questions
          </h2>
          {QUESTIONS.map(({ q, a }) => (
            <div key={q} className={`${SITE_CARD} flex flex-col gap-2 p-6`}>
              <h3 className="font-display text-[1.375rem] font-extrabold leading-7 text-hs-primary">{q}</h3>
              <p className="text-[1.0625rem] leading-7">{a}</p>
            </div>
          ))}
        </div>
        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4" aria-label="Contact and privacy">
          <section className={`${HERO_CARD} flex flex-col gap-3 p-7`} aria-labelledby="contact">
            <h2 id="contact" className="font-display text-[1.625rem] font-extrabold">
              Contact
            </h2>
            <p className="text-base leading-[25px] text-hs-hero-muted">
              If something isn&apos;t working, say which device you&apos;re on and what you tapped, and a screenshot
              helps.
            </p>
            <a href={`mailto:${SUPPORT_EMAIL}`} className={`${PILL_ACTION} w-full`}>
              {SUPPORT_EMAIL}
            </a>
          </section>
          <section className={`${SITE_CARD} flex flex-col gap-2 p-6`} aria-labelledby="privacy">
            <h2 id="privacy" className="font-display text-[1.375rem] font-extrabold text-hs-primary">
              Privacy
            </h2>
            <p className="text-base leading-[25px]">
              Read what FlockNerd collects and how to delete it in the{" "}
              <Link href="/privacy" className={LINK}>
                privacy policy
              </Link>
              .
            </p>
          </section>
        </aside>
      </div>
    </SiteSection>
  );
}
