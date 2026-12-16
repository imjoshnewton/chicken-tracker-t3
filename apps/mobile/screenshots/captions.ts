/** App Store screenshot captions, in store order. `id` names the raw and rendered PNGs (`NN-name.png`). */
export type Device = "iphone" | "ipad";

export type Shot = { id: string; device: Device[]; headline: string; sub: string };

export const SHOTS: Shot[] = [
  { id: "01-today", device: ["iphone", "ipad"], headline: "Count today's eggs in a tap", sub: "By breed or the whole flock" },
  { id: "02-trends", device: ["iphone", "ipad"], headline: "Spot a drop in laying early", sub: "Every breed against its target" },
  { id: "03-summary", device: ["iphone", "ipad"], headline: "Every month, summed up", sub: "Share it with one tap" },
  { id: "04-flock", device: ["iphone", "ipad"], headline: "Every breed in one place", sub: "Hens, lay rates and chores" },
  { id: "05-history", device: ["iphone", "ipad"], headline: "Know what your eggs cost", sub: "Feed and supplies by month" },
];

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
