/**
 * Homestead design tokens, shared by the mobile app (and later the web app).
 * Source of truth for docs/redesign/HANDOFF.md.
 * Contrast is enforced by theme.test.ts.
 */
export type Palette = {
  bg: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  divider: string;
  track: string;
  text: string;
  textMuted: string;
  textAccent: string;
  primary: string;
  onPrimary: string;
  onPrimaryMuted: string;
  action: string;
  actionMuted: string;
  onActionMuted: string;
  onAction: string;
  warm: string;
  warmText: string;
  warmMuted: string;
  warmSoft: string;
  chartHighlight: string;
  chartAlt: string;
  chartMid: string;
  chartSoft: string;
  sage: string;
  success: string;
  sheet: string;
  handle: string;
  scrim: string; // rgba; not for contrastRatio
};

const light: Palette = {
  bg: "#FEF9F6", // screen background
  surface: "#FFFFFF", // cards, inputs, floating bar
  surfaceMuted: "#EAF1EF", // icon badges, date pills
  border: "#EFE6DF",
  divider: "#F3ECE6",
  track: "#F3ECE6", // empty progress bars
  text: "#24353D",
  textMuted: "#5C6B70", // meta lines, 12-13px
  textAccent: "#44706A", // labels, section counts
  primary: "#385968", // headings, hero card, active tab
  onPrimary: "#FFFFFF",
  onPrimaryMuted: "#D5E3E0",
  action: "#E9C46A", // the one primary button per screen
  onAction: "#24353D",
  actionMuted: "#F6EBCB", // third breed avatar
  onActionMuted: "#6B5416",
  warm: "#B5553D", // add button, unread dot, target line, expense bars
  warmText: "#A6513D", // expense amounts, due labels, destructive text
  warmMuted: "#F8E9E3", // expense icon badge
  warmSoft: "#C98F7F", // second spending bar
  chartHighlight: "#385968", // best-day bar
  chartAlt: "#6F9690", // third breed bar
  chartMid: "#5C8A83", // Summary breed bar 2
  chartSoft: "#84A8A3", // Summary breed bar 3
  sage: "#84A8A3", // chart bars, checkbox outline
  success: "#44706A", // completed checkbox, switch on
  sheet: "#FEF9F6", // bottom sheet background
  handle: "#D9CEC6", // sheet grab handle
  scrim: "rgba(36,53,61,0.5)", // behind sheets
};

const dark: Palette = {
  bg: "#131F25",
  surface: "#1D2E36",
  surfaceMuted: "#263C46",
  border: "#2C434E",
  divider: "#263A44",
  track: "#263A44",
  text: "#F2EDE8",
  textMuted: "#A3B3B8",
  textAccent: "#9CC2BC",
  primary: "#9CC2BC", // headings and active tab text on dark
  onPrimary: "#131F25",
  onPrimaryMuted: "#D5E3E0",
  action: "#E9C46A",
  onAction: "#24353D",
  actionMuted: "#3D3620",
  onActionMuted: "#E9C46A",
  warm: "#D9836C",
  warmText: "#E39A85",
  warmMuted: "#40302C",
  warmSoft: "#C98F7F",
  chartHighlight: "#E9C46A",
  chartAlt: "#6F9690",
  chartMid: "#5C8A83",
  chartSoft: "#84A8A3",
  sage: "#6F9690",
  success: "#6FA89F",
  sheet: "#18272E",
  handle: "#3A525D",
  scrim: "rgba(0,0,0,0.6)",
};

export const palette = {
  light,
  dark,
  /** The hero card keeps this fill in both themes. */
  hero: {
    bg: "#385968",
    text: "#FFFFFF",
    muted: "#D5E3E0",
    inset: "rgba(255,255,255,0.14)",
    /** Dividers between month-strip cells. */
    divider: "rgba(255,255,255,0.2)",
    /** Solid fill for the stat strip inside the hero card (the rgba overlay fails 4.5:1 for 12pt labels). */
    strip: "#466573",
    /** The round Add button keeps its warm fill in both themes (dark mockup), with a white icon. */
    warm: "#B5553D",
    onWarm: "#FFFFFF",
  },
} as const;

export type FontRole = "display" | "displaySemi" | "body" | "bodyMedium" | "bodySemi";

export type TypeStyle = { role: FontRole; fontSize: number; lineHeight?: number };

export const typeScale: Record<
  "heroCount" | "bigNumber" | "screenTitle" | "wideTitle" | "pushedTitle" | "stat" | "section" | "rowTitle" | "body" | "label" | "meta",
  TypeStyle
> = {
  heroCount: { role: "display", fontSize: 80, lineHeight: 80 },
  bigNumber: { role: "display", fontSize: 52, lineHeight: 52 },
  screenTitle: { role: "display", fontSize: 28 },
  wideTitle: { role: "display", fontSize: 36, lineHeight: 40 },
  pushedTitle: { role: "display", fontSize: 24 },
  stat: { role: "display", fontSize: 20 },
  section: { role: "displaySemi", fontSize: 16 },
  rowTitle: { role: "bodyMedium", fontSize: 15 },
  body: { role: "body", fontSize: 15 },
  label: { role: "bodySemi", fontSize: 13 },
  meta: { role: "body", fontSize: 12 },
};

export const radius = { card: 20, hero: 28, sheet: 28, input: 14, pill: 999 } as const;
export const space = { screenX: 20, gap: 12, cardX: 14 } as const;
export const size = { touch: 44, button: 52, row: 56, tabBar: 64 } as const;
