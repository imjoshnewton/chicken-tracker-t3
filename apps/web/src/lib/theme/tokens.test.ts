import { describe, expect, test } from "bun:test";
import { contrastRatio } from "@flocknerd/shared/src/contrast";
import { palette } from "@flocknerd/shared/src/theme";
import {
  cssVarName,
  hexToChannels,
  heroVars,
  homesteadBase,
  pageRoot,
  homesteadColors,
  homesteadRadius,
  schemeVars,
} from "./tokens";

describe("hexToChannels", () => {
  test("6-digit hex", () => {
    expect(hexToChannels("#FEF9F6")).toBe("254 249 246");
  });
  test("3-digit hex", () => {
    expect(hexToChannels("#fff")).toBe("255 255 255");
  });
  test("lowercase 6-digit", () => {
    expect(hexToChannels("#131f25")).toBe("19 31 37");
  });
  test("rejects non-hex", () => {
    expect(() => hexToChannels("teal")).toThrow();
    expect(() => hexToChannels("#12345")).toThrow();
  });
});

describe("cssVarName", () => {
  test("camelCase to kebab var", () => {
    expect(cssVarName("onPrimaryMuted")).toBe("--hs-on-primary-muted");
    expect(cssVarName("surfaceMuted")).toBe("--hs-surface-muted");
    expect(cssVarName("bg")).toBe("--hs-bg");
  });
});

describe("schemeVars", () => {
  const light = schemeVars(palette.light, "light");
  const dark = schemeVars(palette.dark, "dark");

  test("every palette key has a var in both schemes", () => {
    for (const key of Object.keys(palette.light)) {
      expect(light[cssVarName(key)]).toBeDefined();
      expect(dark[cssVarName(key)]).toBeDefined();
    }
  });
  test("scrim stays raw", () => {
    expect(light["--hs-scrim"]).toBe(palette.light.scrim);
    expect(dark["--hs-scrim"]).toBe(palette.dark.scrim);
  });
  test("bg channels", () => {
    expect(light["--hs-bg"]).toBe("254 249 246");
    expect(dark["--hs-bg"]).toBe("19 31 37");
  });
  test("bar shadow", () => {
    expect(light["--hs-bar-shadow"]).toBe(`rgb(${hexToChannels(palette.light.text)} / 0.16)`);
    expect(dark["--hs-bar-shadow"]).toBe("rgb(0 0 0 / 0.45)");
  });
  test("dialog shadow", () => {
    expect(light["--hs-dialog-shadow"]).toBe(`rgb(${hexToChannels(palette.light.text)} / 0.3)`);
    expect(dark["--hs-dialog-shadow"]).toBe("rgb(0 0 0 / 0.5)");
  });
});

describe("homesteadBase", () => {
  const base = homesteadBase();
  const LIGHT_ROOT = ":root:has([data-appearance=light], [data-appearance=system]), :root:has([data-appearance=light], [data-appearance=system]) body";
  const DARK_ROOT = ":root:has([data-appearance=dark]), :root:has([data-appearance=dark]) body";
  const SYSTEM_ROOT = ":root:has([data-appearance=system]), :root:has([data-appearance=system]) body";
  test("exactly the six selectors", () => {
    expect(Object.keys(base).sort()).toEqual(
      [
        ":root, [data-appearance=light], .hs-light",
        "[data-appearance=dark]",
        LIGHT_ROOT,
        DARK_ROOT,
        "@media (prefers-color-scheme: dark)",
        ".hs-light",
      ].sort(),
    );
  });
  test("pageRoot covers html and body", () => {
    expect(pageRoot("[data-appearance=dark]")).toBe(DARK_ROOT);
  });
  test("system dark media block uses dark vars", () => {
    expect(base["@media (prefers-color-scheme: dark)"]["[data-appearance=system]"]).toEqual({
      ...schemeVars(palette.dark, "dark"),
      "color-scheme": "dark",
    });
  });
  test("the page's root takes the light background from a light or system scope", () => {
    expect(base[LIGHT_ROOT]).toEqual({ "color-scheme": "light", "background-color": "rgb(254 249 246)" });
  });
  test("the page's root follows an explicit dark scope", () => {
    expect(base[DARK_ROOT]).toEqual({ "color-scheme": "dark", "background-color": "rgb(19 31 37)" });
  });
  test("the page's root follows a system scope when the OS is dark", () => {
    expect(base["@media (prefers-color-scheme: dark)"][SYSTEM_ROOT]).toEqual({
      "color-scheme": "dark",
      "background-color": "rgb(19 31 37)",
    });
  });
  test("root carries light and hero vars", () => {
    const root = base[":root, [data-appearance=light], .hs-light"];
    expect(root["--hs-bg"]).toBe("254 249 246");
    expect(root["--hs-hero-bg"]).toBe(hexToChannels(palette.hero.bg));
    expect(root["--hs-hero-inset"]).toBe(palette.hero.inset);
  });
  test("dark scope and island", () => {
    expect(base["[data-appearance=dark]"]).toEqual({
      ...schemeVars(palette.dark, "dark"),
      "color-scheme": "dark",
    });
    expect(base[".hs-light"]).toEqual({ ...schemeVars(palette.light, "light"), "color-scheme": "light" });
  });
  test("color-scheme follows the scheme", () => {
    expect(base[":root, [data-appearance=light], .hs-light"]["color-scheme"]).toBe("light");
  });
});

describe("homesteadColors", () => {
  test("legacy keys keep their values", () => {
    expect(homesteadColors.primary).toBe(palette.hero.bg);
    expect(homesteadColors.secondary).toBe(palette.light.sage);
    expect(homesteadColors.accent2).toBe(palette.light.action);
    expect(homesteadColors.tirtiary).toBe("#CD7660");
    expect(homesteadColors.accent1).toBe("#e76f51");
  });
  test("hs tokens use the alpha form", () => {
    const value: string = homesteadColors.hs["surface-muted"];
    expect(value).toBe("rgb(var(--hs-surface-muted) / <alpha-value>)");
    expect(homesteadColors.hs.scrim).toBe("var(--hs-scrim)");
    expect(homesteadColors.hs.hero.DEFAULT).toBe("rgb(var(--hs-hero-bg) / <alpha-value>)");
    expect(homesteadColors.hs.hero["on-warm"]).toBe("rgb(var(--hs-hero-on-warm) / <alpha-value>)");
    expect(homesteadColors.hs.hero.inset).toBe("var(--hs-hero-inset)");
  });
  test("hs has a colour for every palette key", () => {
    const hs: Record<string, unknown> = homesteadColors.hs;
    for (const key of Object.keys(palette.light)) {
      expect(hs[cssVarName(key).slice("--hs-".length)]).toBeDefined();
    }
  });
  test("every hs alpha var is emitted by schemeVars or heroVars", () => {
    const emitted = new Set([
      ...Object.keys(schemeVars(palette.light, "light")),
      ...Object.keys(heroVars()),
    ]);
    const names: string[] = [];
    const walk = (o: Record<string, unknown>) => {
      for (const v of Object.values(o)) {
        if (typeof v === "string") {
          const m = /^rgb\(var\((--hs-[a-z-]+)\) \/ <alpha-value>\)$/.exec(v);
          if (m) names.push(m[1]!);
        } else walk(v as Record<string, unknown>);
      }
    };
    walk(homesteadColors.hs);
    expect(names.length).toBeGreaterThan(20);
    for (const n of names) expect(emitted.has(n)).toBe(true);
  });
  test("radius", () => {
    expect(homesteadRadius).toEqual({ card: "20px", hero: "28px", sheet: "28px", input: "14px", pill: "999px" });
  });
});

describe("contrast", () => {
  test("hero pairs", () => {
    expect(contrastRatio(palette.hero.onWarm, palette.hero.warm)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.hero.text, palette.hero.bg)).toBeGreaterThanOrEqual(4.5);
  });
  test("hero focus ring (action on the hero fill) is at least 3:1", () => {
    expect(contrastRatio(palette.light.action, palette.hero.bg)).toBeGreaterThanOrEqual(3);
  });
  test("textAccent on surface in both schemes", () => {
    expect(contrastRatio(palette.light.textAccent, palette.light.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.dark.textAccent, palette.dark.surface)).toBeGreaterThanOrEqual(4.5);
  });
});
