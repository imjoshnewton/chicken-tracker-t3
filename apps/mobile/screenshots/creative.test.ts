import { describe, expect, test } from "bun:test";

import { SHOTS } from "./captions";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ASSETS, bars, jpegSize, SEARCH_SHOT } from "./creative";

describe("ASSETS", () => {
  test("are Apple's sizes and aspect ratios", () => {
    expect([ASSETS.header.width, ASSETS.header.height]).toEqual([3840, 1646]);
    expect([ASSETS.search.width, ASSETS.search.height]).toEqual([3840, 2560]);
    expect([ASSETS.universal.width, ASSETS.universal.height]).toEqual([5244, 2950]);
    expect(ASSETS.search.width / ASSETS.search.height).toBe(3 / 2);
  });

  test("every art safe area lies inside its canvas", () => {
    for (const a of Object.values(ASSETS)) {
      expect(a.safe.x).toBeGreaterThanOrEqual(0);
      expect(a.safe.y).toBeGreaterThanOrEqual(0);
      expect(a.safe.x + a.safe.width).toBeLessThanOrEqual(a.width);
      expect(a.safe.y + a.safe.height).toBeLessThanOrEqual(a.height);
    }
  });

  test("the header and universal assets are PNG, as Apple requires", () => {
    expect(ASSETS.header.file).toEndWith(".png");
    expect(ASSETS.universal.file).toEndWith(".png");
  });

  test("the search image uses a shot that exists on iPhone", () => {
    const shot = SHOTS.find((s) => s.id === SEARCH_SHOT);
    expect(shot).toBeDefined();
    expect(shot!.device).toContain("iphone");
  });
});

describe("bars", () => {
  const svg = bars(3840, 1646, 34, 1180, 250, 29, 4);
  const tops = [...svg.matchAll(/ y="(\d+)"/g)].map((m) => Number(m[1]));

  test("draws one bar per slot, one in each accent color", () => {
    expect(tops.length).toBe(34);
    expect(svg.match(/#e9c46a/g)?.length).toBe(1);
    expect(svg.match(/#cd7660/g)?.length).toBe(1);
  });

  test("keeps the middle bars below the header's safe area", () => {
    const safeBottom = ASSETS.header.safe.y + ASSETS.header.safe.height;
    for (const top of tops.slice(10, 24)) expect(top).toBeGreaterThan(safeBottom);
  });
});

describe("jpegSize", () => {
  const committed = join(import.meta.dir, "creative", ASSETS.search.file);

  test("reads the committed search image", () => {
    expect(jpegSize(committed)).toEqual({ width: 3840, height: 2560 });
  });

  test("skips fill bytes before a marker", () => {
    const b = readFileSync(committed);
    const padded = Buffer.concat([b.subarray(0, 2), Buffer.from([0xff, 0xff]), b.subarray(2)]);
    const path = join(tmpdir(), `flocknerd-padded-${process.pid}.jpg`);
    writeFileSync(path, padded);
    expect(jpegSize(path)).toEqual({ width: 3840, height: 2560 });
  });
});
