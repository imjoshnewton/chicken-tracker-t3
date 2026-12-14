import type { MetadataRoute } from "next";

import { SITE_URL } from "@lib/seo";

/** Crawlers may read the public pages. The app and sign-in pages carry noindex instead of a disallow, so crawlers can see it. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
