/**
 * Homestead design tokens for the mobile redesign.
 * Source of truth for docs/redesign/HANDOFF.md. Not yet wired into any screen.
 * The dark palette is a proposal: it was not mocked up, so check it on a device.
 */
export const palette = {
  light: {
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
    warm: "#B5553D", // add button, unread dot, target line, expense bars
    warmText: "#A8533F", // expense amounts, due labels, destructive text
    sage: "#84A8A3", // chart bars, checkbox outline
    success: "#44706A", // completed checkbox, switch on
  },
  dark: {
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
    warm: "#D9836C",
    warmText: "#E39A85",
    sage: "#6F9690",
    success: "#6FA89F",
  },
  /** The hero card keeps this fill in both themes. */
  hero: { bg: "#385968", text: "#FFFFFF", muted: "#D5E3E0", inset: "rgba(255,255,255,0.14)" },
} as const;

export const fonts = {
  display: "BricolageGrotesque_800ExtraBold", // numbers, screen titles
  displaySemi: "BricolageGrotesque_600SemiBold", // section headings
  body: "InstrumentSans_400Regular",
  bodyMedium: "InstrumentSans_500Medium",
  bodySemi: "InstrumentSans_600SemiBold",
} as const;

export const type = {
  heroCount: { fontFamily: fonts.display, fontSize: 80, lineHeight: 80 },
  bigNumber: { fontFamily: fonts.display, fontSize: 52, lineHeight: 52 },
  screenTitle: { fontFamily: fonts.display, fontSize: 28 },
  pushedTitle: { fontFamily: fonts.display, fontSize: 24 },
  stat: { fontFamily: fonts.display, fontSize: 20 },
  section: { fontFamily: fonts.displaySemi, fontSize: 16 },
  rowTitle: { fontFamily: fonts.bodySemi, fontSize: 15 },
  body: { fontFamily: fonts.body, fontSize: 15 },
  label: { fontFamily: fonts.bodySemi, fontSize: 13 },
  meta: { fontFamily: fonts.body, fontSize: 12 },
} as const;

export const radius = { card: 20, hero: 28, sheet: 28, input: 14, pill: 999 } as const;
export const space = { screenX: 20, gap: 12, cardX: 14 } as const;
export const size = { touch: 44, button: 52, row: 56, tabBar: 64 } as const;
