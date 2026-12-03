import { describe, expect, it } from "bun:test";
import { contrastRatio, palette } from "./index";

describe("contrastRatio", () => {
  it("matches WCAG reference values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    expect(contrastRatio("#FFFFFF", "#385968")).toBeCloseTo(7.51, 1);
  });
});

describe("palette contrast", () => {
  for (const scheme of ["light", "dark"] as const) {
    const p = palette[scheme];
    for (const fg of ["text", "textMuted", "textAccent", "primary", "warmText"] as const)
      for (const bg of ["bg", "surface"] as const)
        it(`${scheme} ${fg} on ${bg} is at least 4.5:1`, () => expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5));
    for (const fg of ["text", "textMuted", "textAccent", "primary"] as const)
      it(`${scheme} ${fg} on sheet is at least 4.5:1`, () => expect(contrastRatio(p[fg], p.sheet)).toBeGreaterThanOrEqual(4.5));
    it(`${scheme} onPrimary on primary`, () => expect(contrastRatio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5));
    it(`${scheme} onAction on action`, () => expect(contrastRatio(p.onAction, p.action)).toBeGreaterThanOrEqual(4.5));
  }
  it("sheet tokens have the specified values", () => {
    expect(palette.light.sheet).toBe("#FEF9F6");
    expect(palette.light.handle).toBe("#D9CEC6");
    expect(palette.dark.sheet).toBe("#18272E");
    expect(palette.dark.handle).toBe("#3A525D");
    expect(palette.light.scrim).toBe("rgba(36,53,61,0.5)");
    expect(palette.dark.scrim).toBe("rgba(0,0,0,0.6)");
  });
  it("hero text and muted text on the hero fill", () => {
    expect(contrastRatio(palette.hero.text, palette.hero.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.hero.muted, palette.hero.bg)).toBeGreaterThanOrEqual(4.5);
  });
  it("hero stat strip: labels at 4.5:1, values (large text) at 3:1", () => {
    expect(contrastRatio(palette.hero.muted, palette.hero.strip)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.hero.text, palette.hero.strip)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.light.action, palette.hero.strip)).toBeGreaterThanOrEqual(3);
  });
  it("Add button icon on the fixed warm fill (non-text 3:1)", () => {
    expect(contrastRatio(palette.hero.onWarm, palette.hero.warm)).toBeGreaterThanOrEqual(3);
  });
  it("selected controls (hero fill) in both themes", () => {
    expect(contrastRatio(palette.hero.text, palette.hero.bg)).toBeGreaterThanOrEqual(4.5);
  });
});
