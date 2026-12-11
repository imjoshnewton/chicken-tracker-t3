import { describe, expect, test } from "bun:test";

import { aboutSeo, blogSeo, homeSeo, noIndex, pageMetadata, softwareApplicationJsonLd } from "./seo";

const pages = { home: homeSeo, about: aboutSeo, blog: blogSeo };

describe("public page search copy", () => {
  for (const [name, seo] of Object.entries(pages)) {
    test(`${name}: title is keyword first, brand last, at most 60 characters`, () => {
      expect(seo.title.length).toBeLessThanOrEqual(60);
      expect(seo.title.startsWith("FlockNerd")).toBe(false);
      expect(seo.title.endsWith("FlockNerd")).toBe(true);
    });

    test(`${name}: description is under 160 characters`, () => {
      expect(seo.description.length).toBeLessThan(160);
    });

    test(`${name}: no em dashes or emoji`, () => {
      expect(`${seo.title} ${seo.description}`).not.toMatch(/[—\u{1F300}-\u{1FAFF}]/u);
    });
  }

  test("the home title leads with the main keyword", () => {
    expect(homeSeo.title).toBe("Chicken Egg Tracker & Flock Manager | FlockNerd");
  });

  test("metadata carries the copy into Open Graph, Twitter and the canonical URL", () => {
    const meta = pageMetadata(aboutSeo);
    expect(meta.title).toEqual({ absolute: aboutSeo.title });
    expect(meta.description).toBe(aboutSeo.description);
    expect(meta.alternates?.canonical).toBe("https://flocknerd.com/about");
    expect(meta.openGraph?.title).toBe(aboutSeo.title);
    expect(meta.openGraph?.description).toBe(aboutSeo.description);
    expect(meta.twitter?.title).toBe(aboutSeo.title);
    expect(pageMetadata(homeSeo).alternates?.canonical).toBe("https://flocknerd.com");
  });

  test("signed-in pages are not indexed", () => {
    expect(noIndex).toEqual({ index: false, follow: false });
  });

  test("the landing page JSON-LD is a SoftwareApplication with no price", () => {
    expect(softwareApplicationJsonLd["@type"]).toBe("SoftwareApplication");
    expect("offers" in softwareApplicationJsonLd).toBe(false);
  });

  test("no page copy promises the app is free", () => {
    for (const seo of Object.values(pages)) expect(`${seo.title} ${seo.description}`).not.toMatch(/\bfree\b/i);
  });
});
