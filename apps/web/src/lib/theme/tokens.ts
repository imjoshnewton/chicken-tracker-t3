/**
 * Homestead tokens for the web app, derived from @flocknerd/shared (the single source).
 * Loaded by tailwind.config.cjs through Tailwind's jiti loader, so it uses deep imports
 * that pull in only the theme files.
 */
import type { Scheme } from "@flocknerd/shared/src/appearance";
import { palette, radius, type Palette } from "@flocknerd/shared/src/theme";

/** Legacy accents with no Homestead equivalent; kept so existing pages render unchanged. */
const LEGACY_TIRTIARY = "#CD7660";
const LEGACY_ACCENT1 = "#e76f51";

/** A #RGB / #RRGGBB colour -> "R G B" decimal channels (space-separated channels for `rgb(var(--x) / <alpha-value>)`). */
export function hexToChannels(hex: string): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`hexToChannels: expected #RGB or #RRGGBB, got "${hex}"`);
  let digits = m[1]!;
  if (digits.length === 3) {
    digits = digits
      .split("")
      .map((d) => d + d)
      .join("");
  }
  const n = parseInt(digits, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/** "surfaceMuted" -> "--hs-surface-muted". */
export function cssVarName(key: string): string {
  return `--hs-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** One CSS variable per palette key (channels; scrim raw) plus the tab-bar and dialog shadow colours. */
export function schemeVars(p: Palette, scheme: Scheme): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(p)) {
    vars[cssVarName(key)] = key === "scrim" ? value : hexToChannels(value);
  }
  vars["--hs-bar-shadow"] =
    scheme === "light" ? `rgb(${hexToChannels(palette.light.text)} / 0.16)` : "rgb(0 0 0 / 0.45)";
  vars["--hs-dialog-shadow"] =
    scheme === "light" ? `rgb(${hexToChannels(palette.light.text)} / 0.3)` : "rgb(0 0 0 / 0.5)";
  return vars;
}

/** The hero card keeps its fill in both schemes, so its vars are defined once on :root. */
export function heroVars(): Record<string, string> {
  const h = palette.hero;
  return {
    "--hs-hero-bg": hexToChannels(h.bg),
    "--hs-hero-text": hexToChannels(h.text),
    "--hs-hero-muted": hexToChannels(h.muted),
    "--hs-hero-strip": hexToChannels(h.strip),
    "--hs-hero-warm": hexToChannels(h.warm),
    "--hs-hero-on-warm": hexToChannels(h.onWarm),
    "--hs-hero-inset": h.inset,
    "--hs-hero-divider": h.divider,
  };
}

/** `<html>` and `<body>` when the page holds a scope matching `scope`. */
export function pageRoot(scope: string): string {
  return `:root:has(${scope}), :root:has(${scope}) body`;
}

/**
 * Base styles: light on :root (and explicit light), dark on an explicit dark scope or a
 * system scope when the OS is dark. The page's root takes the colour scheme and background from
 * the scope inside it, so overscroll, scrollbars and Safari's bars (which tint from the page
 * background, not theme-color) match it instead of the legacy cream. Pages with no scope keep the
 * legacy background. The trailing `.hs-light` entry keeps the legacy light island light when it
 * sits inside a dark scope, whatever the rule order.
 */
export function homesteadBase(): Record<string, any> {
  const light = schemeVars(palette.light, "light");
  const dark = schemeVars(palette.dark, "dark");
  const lightRoot = { "color-scheme": "light", "background-color": `rgb(${light["--hs-bg"]})` };
  const darkRoot = { "color-scheme": "dark", "background-color": `rgb(${dark["--hs-bg"]})` };
  return {
    ":root, [data-appearance=light], .hs-light": { ...light, ...heroVars(), "color-scheme": "light" },
    "[data-appearance=dark]": { ...dark, "color-scheme": "dark" },
    [pageRoot("[data-appearance=light], [data-appearance=system]")]: lightRoot,
    [pageRoot("[data-appearance=dark]")]: darkRoot,
    "@media (prefers-color-scheme: dark)": {
      "[data-appearance=system]": { ...dark, "color-scheme": "dark" },
      [pageRoot("[data-appearance=system]")]: darkRoot,
    },
    ".hs-light": { ...light, "color-scheme": "light" },
  };
}

/** `dark:` applies under a dark (or dark-system) scope, never inside the `.hs-light` island. */
export const DARK_VARIANT = [
  "@media (prefers-color-scheme: dark) { &:is([data-appearance=system] *):not(:is(.hs-light *)) }",
  "&:is([data-appearance=dark] *):not(:is(.hs-light *))",
] as const;

const alpha = <V extends string>(v: V) => `rgb(var(--hs-${v}) / <alpha-value>)` as const;

export const homesteadColors = {
  hs: {
    bg: alpha("bg"),
    surface: alpha("surface"),
    "surface-muted": alpha("surface-muted"),
    border: alpha("border"),
    divider: alpha("divider"),
    track: alpha("track"),
    text: alpha("text"),
    "text-muted": alpha("text-muted"),
    "text-accent": alpha("text-accent"),
    primary: alpha("primary"),
    "on-primary": alpha("on-primary"),
    "on-primary-muted": alpha("on-primary-muted"),
    action: alpha("action"),
    "on-action": alpha("on-action"),
    warm: alpha("warm"),
    "warm-text": alpha("warm-text"),
    "warm-muted": alpha("warm-muted"),
    "chart-highlight": alpha("chart-highlight"),
    "chart-alt": alpha("chart-alt"),
    "action-muted": alpha("action-muted"),
    "on-action-muted": alpha("on-action-muted"),
    "warm-soft": alpha("warm-soft"),
    "chart-mid": alpha("chart-mid"),
    "chart-soft": alpha("chart-soft"),
    sage: alpha("sage"),
    success: alpha("success"),
    sheet: alpha("sheet"),
    handle: alpha("handle"),
    scrim: "var(--hs-scrim)",
    hero: {
      DEFAULT: alpha("hero-bg"),
      text: alpha("hero-text"),
      muted: alpha("hero-muted"),
      strip: alpha("hero-strip"),
      warm: alpha("hero-warm"),
      "on-warm": alpha("hero-on-warm"),
      inset: "var(--hs-hero-inset)",
      divider: "var(--hs-hero-divider)",
    },
  },
  // Legacy names used across the existing pages; values unchanged.
  primary: palette.hero.bg,
  secondary: palette.light.sage,
  accent2: palette.light.action,
  tirtiary: LEGACY_TIRTIARY,
  accent1: LEGACY_ACCENT1,
} as const satisfies Record<string, string | Record<string, string | Record<string, string>>>;

export const homesteadRadius = {
  card: `${radius.card}px`,
  hero: `${radius.hero}px`,
  sheet: `${radius.sheet}px`,
  input: `${radius.input}px`,
  pill: `${radius.pill}px`,
} as const;
