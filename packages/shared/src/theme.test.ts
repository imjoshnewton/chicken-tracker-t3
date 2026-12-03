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
    it(`${scheme} warmText on warmMuted and primary on surfaceMuted (icons, 3:1)`, () => {
      expect(contrastRatio(p.warmText, p.warmMuted)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(p.primary, p.surfaceMuted)).toBeGreaterThanOrEqual(3);
    });
    it(`${scheme} chart tokens`, () => {
      expect(contrastRatio(p.chartHighlight, p.surface)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(p.chartAlt, p.surface)).toBeGreaterThanOrEqual(3);
    });
    it(`${scheme} onPrimary on primary`, () => expect(contrastRatio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5));
    it(`${scheme} onAction on action`, () => expect(contrastRatio(p.onAction, p.action)).toBeGreaterThanOrEqual(4.5));
  }
  for (const scheme of ["light", "dark"] as const) {
    const p = palette[scheme];
    it(`${scheme} avatar initials (13pt) at 4.5:1`, () => {
      expect(contrastRatio(p.onActionMuted, p.actionMuted)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.warmText, p.warmMuted)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.primary, p.surfaceMuted)).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("step-4 tokens have the specified values", () => {
    expect(palette.light.actionMuted).toBe("#F6EBCB");
    expect(palette.dark.actionMuted).toBe("#3D3620");
    expect(palette.light.onActionMuted).toBe("#6B5416");
    expect(palette.dark.onActionMuted).toBe("#E9C46A");
    for (const s of ["light", "dark"] as const) {
      expect(palette[s].chartMid).toBe("#5C8A83");
      expect(palette[s].chartSoft).toBe("#84A8A3");
      expect(palette[s].warmSoft).toBe("#C98F7F");
    }
  });
  it("sheet tokens have the specified values", () => {
    expect(palette.light.sheet).toBe("#FEF9F6");
    expect(palette.light.handle).toBe("#D9CEC6");
    expect(palette.dark.sheet).toBe("#18272E");
    expect(palette.dark.handle).toBe("#3A525D");
    expect(palette.light.scrim).toBe("rgba(36,53,61,0.5)");
    expect(palette.dark.scrim).toBe("rgba(0,0,0,0.6)");
  });
  it("new tokens have the specified values", () => {
    expect(palette.light.warmMuted).toBe("#F8E9E3");
    expect(palette.dark.warmMuted).toBe("#40302C");
    expect(palette.light.chartHighlight).toBe("#385968");
    expect(palette.dark.chartHighlight).toBe("#E9C46A");
    expect(palette.light.chartAlt).toBe("#6F9690");
    expect(palette.dark.chartAlt).toBe("#6F9690");
    expect(palette.hero.divider).toBe("rgba(255,255,255,0.2)");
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
