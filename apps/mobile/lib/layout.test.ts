import { describe, expect, test } from "bun:test";

import { columnFrame, isWide, sheetSideInset } from "./layout";

describe("isWide", () => {
  test("switches at 780 pt", () => {
    expect(isWide(779)).toBe(false);
    expect(isWide(780)).toBe(true);
    expect(isWide(1194)).toBe(true);
    expect(isWide(744)).toBe(false);
    expect(isWide(NaN)).toBe(false);
  });
});

describe("columnFrame", () => {
  test("phone is the centred 640 column", () => {
    const f = columnFrame(false);
    expect(f).toEqual({ maxWidth: 640, alignSelf: "center" });
    expect("paddingHorizontal" in f).toBe(false);
    expect("gap" in f).toBe(false);
  });
  test("wide is the left-aligned 1080 frame", () => {
    expect(columnFrame(true)).toEqual({
      maxWidth: 1080,
      alignSelf: "flex-start",
      paddingHorizontal: 32,
      gap: 20,
    });
    expect(columnFrame(true, 760).maxWidth).toBe(760);
  });
});

describe("sheetSideInset", () => {
  test("centres a 560 sheet on wide only", () => {
    expect(sheetSideInset(700)).toBe(0);
    expect(sheetSideInset(780)).toBe(110);
    expect(sheetSideInset(1366)).toBe(403);
  });
});
