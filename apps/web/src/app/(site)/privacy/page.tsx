import Link from "next/link";
import type { Metadata } from "next";

import { pageMetadata, privacySeo, SUPPORT_EMAIL } from "@lib/seo";

export const metadata: Metadata = pageMetadata(privacySeo);

const EFFECTIVE = "December 15, 2026";

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="mb-2 text-3xl font-bold text-primary sm:text-4xl">Privacy policy</h1>
      <p className="mb-10 text-lg font-medium text-tertiary">Effective {EFFECTIVE}</p>

      <div className="prose prose-lg max-w-none text-gray-700">
        <p>
          FlockNerd is an egg and flock tracker made by one person, Josh Newton, in Pennsylvania. This
          policy covers the FlockNerd iPhone and iPad app and the website at flocknerd.com. It says what
          FlockNerd collects, why, who helps run it, and how to delete it.
        </p>
        <p>
          The short version: FlockNerd keeps what you enter so it can show it back to you. It doesn&apos;t
          sell your data, show ads, or track you across other apps and websites.
        </p>

        <h2>What FlockNerd collects</h2>
        <h3>Your account</h3>
        <p>
          When you sign up, FlockNerd gets your name, email address and profile picture from the way you
          sign in: email, Google, or Sign in with Apple. If you use Apple&apos;s Hide My Email, FlockNerd
          only sees the private relay address Apple gives it.
        </p>
        <h3>What you enter</h3>
        <ul>
          <li>Your flocks: names, descriptions, type and an optional ZIP code.</li>
          <li>Breeds: names, how many birds, typical eggs per year, and descriptions.</li>
          <li>Egg logs, with any notes you add.</li>
          <li>Expenses: amounts, dates, categories and memos.</li>
          <li>Chores: titles, descriptions, due dates and whether they&apos;re done.</li>
          <li>Photos you choose to add to a flock or breed.</li>
        </ul>
        <p>
          The ZIP code is only used to work out roughly how far north your flock is, so the daily egg
          target can follow the season. FlockNerd looks this up in a table built into the app. It
          doesn&apos;t use your device&apos;s location, and the ZIP code isn&apos;t sent to any mapping
          service.
        </p>
        <h3>Website visits</h3>
        <p>
          The website uses Vercel Web Analytics to count page views. It records the page, the site you
          came from, your country, and your browser and device type. It doesn&apos;t use cookies and
          doesn&apos;t identify you. The iPhone and iPad app has no analytics.
        </p>
        <h3>Cookies</h3>
        <p>
          The website uses cookies to keep you signed in and to remember your appearance setting and
          which flock you last opened. There are no advertising cookies.
        </p>
        <h3>What FlockNerd doesn&apos;t collect</h3>
        <p>
          No precise location, contacts, health data, or advertising identifiers. The app only reads a
          photo when you pick one to add.
        </p>

        <h2>How it&apos;s used</h2>
        <p>
          Only to run FlockNerd: to show your flocks, logs, trends and monthly summaries, to keep your
          data in sync between devices and the website, to send in-app notices such as your monthly
          summary, and to answer you when you ask for help.
        </p>

        <h2>Who helps run FlockNerd</h2>
        <p>
          These companies store or handle data for FlockNerd. They may only use it to provide their
          service.
        </p>
        <ul>
          <li>
            <strong>Clerk</strong>: sign-in and account management. Clerk holds your name, email,
            profile picture and sign-in details.
          </li>
          <li>
            <strong>Neon</strong>: the database that stores your account and everything you enter.
          </li>
          <li>
            <strong>Vercel</strong>: hosts the website and the app&apos;s server, and provides the
            website analytics above.
          </li>
          <li>
            <strong>Google Firebase (Cloud Storage)</strong>: stores the photos you add.
          </li>
          <li>
            <strong>Apple and Google</strong>: if you sign in with them, they confirm who you are under
            their own privacy policies.
          </li>
        </ul>
        <p>
          FlockNerd doesn&apos;t sell or rent your data, and doesn&apos;t share it with anyone else
          unless the law requires it.
        </p>

        <h2>Things you share</h2>
        <p>
          The Share button on a monthly summary passes a short text summary to your device&apos;s share
          sheet. You choose where it goes.
        </p>
        <p>
          If you connect Home Assistant or another tool using your flock&apos;s egg-count links, anyone
          who has a link that contains your flock&apos;s ID can read that flock&apos;s egg counts. Keep
          those links private.
        </p>

        <h2>Keeping and deleting your data</h2>
        <p>
          Your data stays as long as you have an account. You can edit or delete any flock, breed, log,
          expense or chore at any time.
        </p>
        <p>
          To delete your account, open Settings in the FlockNerd app on iPhone or iPad and choose{" "}
          <strong>Delete account</strong>. If you only use the website, email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from your account&apos;s email
          address and your account will be deleted the same way. This deletes your account, your flocks and everything in
          them, and your photos. If you signed in with Apple, FlockNerd also tells Apple to stop sharing
          your Apple ID with it. Deletion starts right away. If photo removal fails, FlockNerd keeps
          retrying until they&apos;re gone. Copies in the hosting companies&apos; backups expire on
          their own schedule.
        </p>
        <p>
          You can also ask for a copy of your data, or for it to be deleted, by emailing{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>

        <h2>Security</h2>
        <p>
          Data travels over encrypted connections, and your account is protected by Clerk&apos;s
          sign-in.
        </p>

        <h2>Children</h2>
        <p>
          FlockNerd isn&apos;t aimed at children under 13 and doesn&apos;t knowingly collect their
          data. If you think a child has made an account, email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and it will be deleted.
        </p>

        <h2>Changes</h2>
        <p>
          If this policy changes, the new version will be posted here with a new effective date.
        </p>

        <h2>Contact</h2>
        <p>
          Questions about privacy: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. For other
          help, see the <Link href="/support">support page</Link>.
        </p>
      </div>
    </div>
  );
}
