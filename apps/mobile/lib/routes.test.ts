import { describe, expect, it } from "bun:test";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

const APP_DIR = join(import.meta.dir, "..", "app");

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return /\.(tsx?|jsx?)$/.test(entry.name) ? [path] : [];
  });
}

/** The URL Expo Router gives a route file: groups like `(app)` drop out and `index` is its folder. */
function urlOf(file: string): string | null {
  const parts = relative(APP_DIR, file).replace(/\.(tsx?|jsx?)$/, "").split(sep);
  const name = parts[parts.length - 1]!;
  // Layouts, special files (+html, +not-found) and underscore-private paths are not routes.
  if (name.startsWith("_") || name.startsWith("+")) return null;
  if (parts.some((p) => p.startsWith("_"))) return null;
  const segments = parts.filter((p) => !/^\(.*\)$/.test(p) && p !== "index");
  return `/${segments.join("/")}`;
}

describe("app routes", () => {
  it("never give two files the same URL", () => {
    // Two files on one URL make navigation ambiguous: a retired (tabs)/settings redirect to /(app)/settings
    // resolved to itself and looped until React gave up ("Maximum update depth exceeded").
    const byUrl = new Map<string, string[]>();
    for (const file of routeFiles(APP_DIR)) {
      const url = urlOf(file);
      if (url === null) continue;
      byUrl.set(url, [...(byUrl.get(url) ?? []), relative(APP_DIR, file)]);
    }
    const duplicates = [...byUrl.entries()].filter(([, files]) => files.length > 1);
    expect(duplicates).toEqual([]);
    expect(byUrl.get("/settings")).toEqual([join("(app)", "settings.tsx")]);
  });
});
