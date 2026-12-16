/** App Store screenshot captions, in store order. `id` names the raw and rendered PNGs (`NN-name.png`). */
export type Device = "iphone" | "ipad";

/** The ground a shot sits on. The set alternates, so the first three in search read teal, cream, teal. */
export type Ground = "teal" | "cream";

/**
 * `eyebrow` is the small label above the headline. `accent` is the part of `headline` set in the accent color; it must
 * appear in the headline exactly once.
 */
export type Shot = {
  id: string;
  device: Device[];
  ground: Ground;
  eyebrow: string;
  headline: string;
  accent: string;
  sub: string;
};

export const SHOTS: Shot[] = [
  {
    id: "01-today",
    device: ["iphone", "ipad"],
    ground: "teal",
    eyebrow: "Today",
    headline: "Count today's eggs in a tap",
    accent: "in a tap",
    sub: "By breed or the whole flock",
  },
  {
    id: "02-trends",
    device: ["iphone", "ipad"],
    ground: "cream",
    eyebrow: "Trends",
    headline: "Spot a drop in laying early",
    accent: "early",
    sub: "Every breed against its target",
  },
  {
    id: "03-summary",
    device: ["iphone", "ipad"],
    ground: "teal",
    eyebrow: "Monthly summary",
    headline: "Every month, summed up",
    accent: "summed up",
    sub: "Share it with one tap",
  },
  {
    id: "04-flock",
    device: ["iphone", "ipad"],
    ground: "cream",
    eyebrow: "Your flock",
    headline: "Every breed in one place",
    accent: "in one place",
    sub: "Hens, lay rates and chores",
  },
  {
    id: "05-history",
    device: ["iphone", "ipad"],
    ground: "teal",
    eyebrow: "Costs",
    headline: "Know what your eggs cost",
    accent: "cost",
    sub: "Feed and supplies by month",
  },
];

export const MAX_EYEBROW_CHARS = 18;
export const MAX_LINES = 2;
export const MAX_LINE_CHARS = 32;

/** Greedy word wrap at `MAX_LINE_CHARS`: the line rule a caption must fit. */
export function wrapCaption(text: string, width = MAX_LINE_CHARS): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Apple's portrait store sizes and the App Store Connect display type each set is uploaded as. */
export const STORE_SIZES: Record<Device, { width: number; height: number; displayType: string }> = {
  iphone: { width: 1320, height: 2868, displayType: "APP_IPHONE_67" },
  ipad: { width: 2064, height: 2752, displayType: "APP_IPAD_PRO_3GEN_129" },
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A headline as HTML, with its accent phrase wrapped in `<em>`. */
export function headlineHtml(shot: Pick<Shot, "headline" | "accent">): string {
  const at = shot.headline.indexOf(shot.accent);
  if (shot.accent === "" || at < 0) return escapeHtml(shot.headline);
  const before = shot.headline.slice(0, at);
  const after = shot.headline.slice(at + shot.accent.length);
  return `${escapeHtml(before)}<em>${escapeHtml(shot.accent)}</em>${escapeHtml(after)}`;
}

export { escapeHtml };
