import { describe, expect, test } from "bun:test";
import { legacyHistoryRedirect } from "./legacy-redirect";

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
