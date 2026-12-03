import { describe, expect, test } from "bun:test";
import { LEGACY_REDIRECT_STATUS, legacyHistoryRedirect, legacyRedirectFor } from "./legacy-redirect";

const q = (s: string) => new URLSearchParams(s);

describe("legacyHistoryRedirect", () => {
  test("Logs with a flock id keeps the flock and drops the page", () => {
    expect(legacyHistoryRedirect("/app/logs", q("flockId=abc123&page=3"))).toBe("/app/history?flock=abc123");
  });

  test("Expenses with a trailing slash and only a page: bare History", () => {
    expect(legacyHistoryRedirect("/app/expenses/", q("page=2"))).toBe("/app/history");
  });

  test("an unsafe flock id is dropped", () => {
    expect(legacyHistoryRedirect("/app/logs", q("flockId=../x"))).toBe("/app/history");
    expect(legacyHistoryRedirect("/app/logs", q("flockId="))).toBe("/app/history");
    expect(legacyHistoryRedirect("/app/logs", q(`flockId=${"a".repeat(65)}`))).toBe("/app/history");
  });

  test("a 64-character id with _ and - is kept", () => {
    const id = `${"a".repeat(62)}_-`;
    expect(legacyHistoryRedirect("/app/expenses", q(`flockId=${id}`))).toBe(`/app/history?flock=${id}`);
  });

  test.each(["/app/logs-old", "/app/history", "/app/logs//", "/app/logs/x", "/app", "/api/eggs", "/logs"])(
    "%s -> null",
    (path) => {
      expect(legacyHistoryRedirect(path, q(""))).toBeNull();
    },
  );
});

describe("legacyRedirectFor", () => {
  test.each(["GET", "HEAD"])("%s on an old URL: the History target", (method) => {
    expect(legacyRedirectFor(method, "/app/logs", q("flockId=abc123&page=3"))).toBe("/app/history?flock=abc123");
    expect(legacyRedirectFor(method, "/app/expenses", q(""))).toBe("/app/history");
  });

  test.each(["POST", "PUT", "PATCH", "DELETE", "OPTIONS"])("%s (e.g. a stale tab's server action): null", (method) => {
    expect(legacyRedirectFor(method, "/app/logs", q("flockId=abc123"))).toBeNull();
    expect(legacyRedirectFor(method, "/app/expenses", q(""))).toBeNull();
  });

  test("GET elsewhere: null", () => {
    expect(legacyRedirectFor("GET", "/app/history", q(""))).toBeNull();
    expect(legacyRedirectFor("GET", "/api/eggs", q(""))).toBeNull();
  });
});

describe("LEGACY_REDIRECT_STATUS", () => {
  test("temporary (307) for this release, so a rollback is not stuck behind a cached redirect", () => {
    expect(LEGACY_REDIRECT_STATUS).toBe(307);
  });
});
