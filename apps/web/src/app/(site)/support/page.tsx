import Link from "next/link";
import type { Metadata } from "next";

import { pageMetadata, SUPPORT_EMAIL, supportSeo } from "@lib/seo";

export const metadata: Metadata = pageMetadata(supportSeo);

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
        Yes. Sign in at <Link href="/auth/sign-in">flocknerd.com</Link> with the same account you
        use in the app, and everything stays in sync.
      </>
    ),
  },
  {
    q: "How do I delete my account?",
    a: (
      <>
        In the FlockNerd app on iPhone or iPad, open <strong>Settings</strong> and choose{" "}
        <strong>Delete account</strong>. If you only use the website, email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from your account&apos;s email
        address. This deletes your account, your flocks and everything in
        them, and your photos. It can&apos;t be undone. See the{" "}
        <Link href="/privacy">privacy policy</Link> for the details.
      </>
    ),
  },
];

export default function SupportPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="mb-2 text-3xl font-bold text-primary sm:text-4xl">Help and support</h1>
      <p className="mb-10 text-lg font-medium text-tertiary">
        FlockNerd is made by one chicken keeper. Questions, bugs and ideas all go to the same place.
      </p>

      <div className="prose prose-lg max-w-none text-gray-700">
        <h2>Contact</h2>
        <p>
          Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. If something isn&apos;t
          working, say which device you&apos;re on and what you tapped, and a screenshot helps.
        </p>

        <h2>Common questions</h2>
        {QUESTIONS.map(({ q, a }) => (
          <div key={q}>
            <h3>{q}</h3>
            <p>{a}</p>
          </div>
        ))}

        <h2>Privacy</h2>
        <p>
          Read what FlockNerd collects and how to delete it in the{" "}
          <Link href="/privacy">privacy policy</Link>.
        </p>
      </div>
    </div>
  );
}
