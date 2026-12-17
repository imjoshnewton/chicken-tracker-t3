import { describe, expect, test } from "bun:test";

import { isActiveSiteLink } from "./nav";

describe("isActiveSiteLink", () => {
  test("is current on its own page and the pages under it", () => {
    expect(isActiveSiteLink("/blog", "/blog")).toBe(true);
    expect(isActiveSiteLink("/blog/", "/blog")).toBe(true);
    expect(isActiveSiteLink("/blog/raising-chicks", "/blog")).toBe(true);
    expect(isActiveSiteLink("/about", "/about")).toBe(true);
  });

  test("is not current elsewhere, including pages that only share a prefix", () => {
    expect(isActiveSiteLink("/", "/blog")).toBe(false);
    expect(isActiveSiteLink("/blogroll", "/blog")).toBe(false);
    expect(isActiveSiteLink("/support", "/about")).toBe(false);
    expect(isActiveSiteLink(null, "/about")).toBe(false);
  });
});
