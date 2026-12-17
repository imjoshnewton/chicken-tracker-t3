import { describe, expect, it } from "bun:test";
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";

const APP_DIR = join(import.meta.dir, "..", "app");

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return /\.(tsx?|jsx?)$/.test(entry.name) ? [path] : [];
  });
}

/**
 * The URL Expo Router gives a route file (path relative to app/): groups like `(app)` drop out and `index` is its
 * folder. `+not-found` is a catch-all (`*not-found`) and still a route. Layouts, the special root files (+html,
 * +native-intent, +middleware) and API routes (`name+api`) are not screens; other underscore names are routes.
 */
function urlOf(relPath: string): string | null {
  const parts = relPath.replace(/\.(tsx?|jsx?)$/, "").split(/[\\/]/);
  const name = parts[parts.length - 1]!;
  if (name === "_layout" || name.endsWith("+api")) return null;
  if (["+html", "+native-intent", "+middleware"].includes(name)) return null;
  const segments = parts
    .filter((p) => !/^\(.*\)$/.test(p) && p !== "index")
    .map((p) => (p === "+not-found" ? "*not-found" : p));
  return `/${segments.join("/")}`;
}

describe("app routes", () => {
  it("map files to URLs the way Expo Router does", () => {
    expect(urlOf("(app)/settings.tsx")).toBe("/settings");
    expect(urlOf("(app)/(tabs)/settings.tsx")).toBe("/settings");
    expect(urlOf("(app)/(tabs)/index.tsx")).toBe("/");
    expect(urlOf("(app)/flocks/[flockId]/index.tsx")).toBe("/flocks/[flockId]");
    expect(urlOf("(a)/_hidden.tsx")).toBe("/_hidden");
    expect(urlOf("(b)/_hidden.tsx")).toBe("/_hidden");
    expect(urlOf("_deprecated_tabs/two.tsx")).toBe("/_deprecated_tabs/two");
    expect(urlOf("(app)/_layout.tsx")).toBeNull();
    expect(urlOf("+not-found.tsx")).toBe("/*not-found");
    expect(urlOf("(a)/+not-found.tsx")).toBe("/*not-found");
    expect(urlOf("+html.tsx")).toBeNull();
    expect(urlOf("(app)/hello+api.ts")).toBeNull();
  });

  it("never give two files the same URL", () => {
    // Two files on one URL make navigation ambiguous: a retired (tabs)/settings redirect to /(app)/settings
    // resolved to itself and looped until React gave up ("Maximum update depth exceeded").
    const byUrl = new Map<string, string[]>();
    for (const file of routeFiles(APP_DIR)) {
      const url = urlOf(relative(APP_DIR, file));
      if (url === null) continue;
      byUrl.set(url, [...(byUrl.get(url) ?? []), relative(APP_DIR, file)]);
    }
    const duplicates = [...byUrl.entries()].filter(([, files]) => files.length > 1);
    expect(duplicates).toEqual([]);
    expect(byUrl.get("/settings")).toEqual([join("(app)", "settings.tsx")]);
  });
});
