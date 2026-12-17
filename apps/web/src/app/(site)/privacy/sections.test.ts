import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";

describe("privacy page", () => {
  test("the On this page list matches the policy's H2s, in order", () => {
    const source = readFileSync(join(import.meta.dir, "page.tsx"), "utf8");
    const headings = [...source.matchAll(/<h2 id="([^"]+)">/g)].map((m) => m[1]);
    const listed = [...source.matchAll(/\{ id: "([^"]+)", title:/g)].map((m) => m[1]);
    expect(headings.length).toBe(9);
    expect(listed).toEqual(headings);
  });
});
