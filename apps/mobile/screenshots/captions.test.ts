import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { MAX_LINE_CHARS, MAX_LINES, SHOTS, wrapCaption } from "./captions";
import { summaryMonth } from "./month";

const flow = (device: "iphone" | "ipad") => readFileSync(join(import.meta.dir, "flows", `${device}.yaml`), "utf8");

describe("SHOTS", () => {
  test("lists the six shots in store order", () => {
    expect(SHOTS.map((s) => s.id)).toEqual([
      "01-today",
      "02-week",
      "03-trends",
      "04-summary",
      "05-flock",
      "06-history",
    ]);
  });

  test("ids are unique NN-name file names", () => {
    const ids = SHOTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^\d\d-[a-z]+(-[a-z]+)*$/);
  });

  test("every caption fits in 2 lines of at most 32 characters", () => {
    for (const s of SHOTS) {
      for (const text of [s.headline, s.sub]) {
        expect(text.trim()).toBe(text);
        expect(text.length).toBeGreaterThan(0);
        const lines = wrapCaption(text);
        expect(lines.length).toBeLessThanOrEqual(MAX_LINES);
        for (const line of lines) expect(line.length).toBeLessThanOrEqual(MAX_LINE_CHARS);
      }
    }
  });

  test("no caption promises a price", () => {
    for (const s of SHOTS) expect(`${s.headline} ${s.sub}`).not.toMatch(/free|\$|price/i);
  });

  test("every shot is on both devices except the week card, which is iPhone only", () => {
    for (const s of SHOTS) {
      expect(s.device).toEqual(s.id === "02-week" ? ["iphone"] : ["iphone", "ipad"]);
    }
  });

  test("each device's flow takes exactly that device's shots, in order", () => {
    for (const device of ["iphone", "ipad"] as const) {
      const taken = [...flow(device).matchAll(/takeScreenshot:\s*(\S+)/g)].map((m) => m[1]);
      expect(taken).toEqual(SHOTS.filter((s) => s.device.includes(device)).map((s) => s.id));
    }
  });
});

describe("wrapCaption", () => {
  test("breaks at word boundaries, greedily", () => {
    expect(wrapCaption("A target that follows the seasons")).toEqual(["A target that follows the", "seasons"]);
    expect(wrapCaption("Every month, summed up")).toEqual(["Every month, summed up"]);
  });
});

describe("summaryMonth", () => {
  test("is the June before demo mode's May 15", () => {
    expect(summaryMonth(new Date(2026, 11, 15))).toBe("2025-06");
    expect(summaryMonth(new Date(2026, 4, 15))).toBe("2025-06");
    expect(summaryMonth(new Date(2026, 4, 14))).toBe("2024-06");
  });
});
