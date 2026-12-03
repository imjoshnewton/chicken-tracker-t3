import { describe, expect, test } from "bun:test";
import { APPEARANCE_COOKIE, FLOCK_COOKIE, cookieString, cookieValueFrom, expiredCookieString } from "./cookies";

describe("cookies", () => {
  test("cookie names", () => {
    expect(APPEARANCE_COOKIE).toBe("fn-appearance");
    expect(FLOCK_COOKIE).toBe("fn-flock");
  });

  test("cookieString encodes the value and sets a year-long, site-wide, Lax cookie", () => {
    expect(cookieString("fn-flock", "a b")).toBe(
      "fn-flock=a%20b; Path=/; Max-Age=31536000; SameSite=Lax",
    );
  });

  test("expiredCookieString clears the cookie at the same path", () => {
    expect(expiredCookieString("fn-flock")).toBe("fn-flock=; Path=/; Max-Age=0; SameSite=Lax");
  });
});

describe("cookieValueFrom", () => {
  test("reads and decodes the named cookie", () => {
    expect(cookieValueFrom("a=1; fn-flock=b%20c; z=2", FLOCK_COOKIE)).toBe("b c");
  });

  test("does not match a cookie whose name only ends with the name", () => {
    expect(cookieValueFrom("xfn-flock=b", FLOCK_COOKIE)).toBeNull();
  });

  test("missing or empty: null", () => {
    expect(cookieValueFrom("", FLOCK_COOKIE)).toBeNull();
    expect(cookieValueFrom("fn-flock=", FLOCK_COOKIE)).toBeNull();
  });
});
