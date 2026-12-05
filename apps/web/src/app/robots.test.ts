import { describe, expect, mock, test } from "bun:test";

mock.module("@lib/blog", () => ({
  getAllPosts: () => [{ slug: "first-eggs", date: "2026-03-01" }],
}));

const robots = (await import("./robots")).default;
const sitemap = (await import("./sitemap")).default;

describe("robots and sitemap", () => {
  test("robots allows the site, blocks the API and points at the sitemap", () => {
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
      sitemap: "https://flocknerd.com/sitemap.xml",
    });
  });

  test("the sitemap lists only public pages and blog posts", () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls).toEqual([
      "https://flocknerd.com",
      "https://flocknerd.com/about",
      "https://flocknerd.com/blog",
      "https://flocknerd.com/blog/first-eggs",
    ]);
    expect(urls.some((url) => url.includes("/app") || url.includes("/auth"))).toBe(false);
  });
});
