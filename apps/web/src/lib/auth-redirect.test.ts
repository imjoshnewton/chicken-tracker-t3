import { describe, expect, test } from "bun:test";

import { getDefaultSignInRedirect, getDefaultSignUpRedirect } from "./auth-redirect";

describe("getDefaultSignInRedirect", () => {
  test("no value goes to the app", () => {
    expect(getDefaultSignInRedirect(undefined)).toBe("/app");
  });

  test("a site path is kept", () => {
    expect(getDefaultSignInRedirect("/app/history")).toBe("/app/history");
  });

  test("an absolute URL keeps its path, query and hash", () => {
    expect(getDefaultSignInRedirect("https://flocknerd.com/app/trends?x=1#h")).toBe("/app/trends?x=1#h");
  });

  test("the first of several values is used", () => {
    expect(getDefaultSignInRedirect(["/app/trends", "/x"])).toBe("/app/trends");
  });

  test("a protocol-relative URL drops the host and keeps the path on the site", () => {
    expect(getDefaultSignInRedirect("//example.com/x")).toBe("/x");
  });

  test("an encoded backslash is part of the path", () => {
    expect(getDefaultSignInRedirect("https://flocknerd.com/%5C/x")).toBe("/%5C/x");
  });

  test("the auth pages fall back to the app", () => {
    expect(getDefaultSignInRedirect("/auth/sign-in?x=1")).toBe("/app");
  });

  test("a path that would read as another host falls back to the app", () => {
    expect(getDefaultSignInRedirect("https://flocknerd.com//example.com")).toBe("/app");
  });

  test("a backslash host stays on the site", () => {
    expect(getDefaultSignInRedirect("/\\evil.com")).toBe("/");
  });

  test("another site's URL keeps only its path", () => {
    expect(getDefaultSignInRedirect("https://evil.com")).toBe("/");
  });

  test("a script URL falls back to the app", () => {
    expect(getDefaultSignInRedirect("javascript:alert(1)")).toBe("/app");
  });

  test("a tab-split protocol-relative URL stays on the site", () => {
    expect(getDefaultSignInRedirect("/\t/evil.com")).toBe("/");
  });
});

describe("getDefaultSignUpRedirect", () => {
  test("goes to onboarding", () => {
    expect(getDefaultSignUpRedirect()).toBe("/app/onboarding");
  });
});
