import { describe, expect, test } from "bun:test";
import { APPEARANCE_COOKIE, FLOCK_COOKIE, cookieString } from "./cookies";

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
});
