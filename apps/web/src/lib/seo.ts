import type { Metadata } from "next";

/**
 * Search and share copy for the public pages. Titles put the search keyword first and the brand last.
 * Descriptions stay under 160 characters. The evidence for each keyword is in
 * docs/aso/keyword-proposal-2026-12-05.md.
 */

export const SITE_URL = "https://flocknerd.com";
export const SITE_NAME = "FlockNerd";
const OG_IMAGE = `${SITE_URL}/og-image.png`;

export interface PageSeo {
  /** The full `<title>`, keyword first, brand last. */
  title: string;
  description: string;
  /** Path under SITE_URL, for the canonical and Open Graph URLs. */
  path: string;
}

export const homeSeo: PageSeo = {
  title: "Chicken Egg Tracker & Flock Manager | FlockNerd",
  description:
    "Chicken egg tracker for backyard flocks. Log daily eggs, feed and flock costs, breeds, and coop chores. For chickens, ducks, and quail.",
  path: "/",
};

export const aboutSeo: PageSeo = {
  title: "Egg Tracker Built by a Chicken Keeper | About FlockNerd",
  description:
    "FlockNerd is an egg tracker for backyard flocks, made by one chicken keeper in Pennsylvania. Here is who makes it and why.",
  path: "/about",
};

export const privacySeo: PageSeo = {
  title: "Privacy Policy | FlockNerd",
  description:
    "What FlockNerd collects, why, who helps run it, and how to delete your account and data.",
  path: "/privacy",
};

export const supportSeo: PageSeo = {
  title: "Help and Support | FlockNerd",
  description:
    "Get help with FlockNerd: contact the maker, delete your account, and answers to common questions about egg targets and sign-in.",
  path: "/support",
};

/** Where help and privacy requests go. */
export const SUPPORT_EMAIL = "support@flocknerd.com";

export const blogSeo: PageSeo = {
  title: "Backyard Chicken Keeping Blog | FlockNerd",
  description:
    "Tips and guides on backyard chicken keeping and egg production, from the chicken keeper who makes FlockNerd.",
  path: "/blog",
};

/** Next.js metadata for a public page: title, description, canonical URL, Open Graph and Twitter card. */
export function pageMetadata(seo: PageSeo): Metadata {
  const url = `${SITE_URL}${seo.path === "/" ? "" : seo.path}`;
  return {
    title: { absolute: seo.title },
    description: seo.description,
    alternates: { canonical: url },
    openGraph: {
      title: seo.title,
      description: seo.description,
      url,
      siteName: SITE_NAME,
      type: "website",
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: homeSeo.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images: [OG_IMAGE],
      site: "@imjoshnewton",
    },
  };
}

/** For signed-in app pages and sign-in screens: keep them out of search results. */
export const noIndex: Metadata["robots"] = { index: false, follow: false };

/** schema.org SoftwareApplication data for the landing page. No price: FlockNerd will be paid later, so none is promised here. */
export const softwareApplicationJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE_NAME,
  url: SITE_URL,
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Web",
  description: homeSeo.description,
} as const;
