/**
 * Renders the App Store creative assets (the product page header, the search results image and the universal asset)
 * into `creative/`.
 *
 *   bun screenshots/creative.ts
 *
 * Sizes and art safe areas are Apple's (App Store Connect Help > Reference > Creative assets specifications, read
 * 2026-12-16). Everything that must stay visible sits inside the safe area; the script fails if it does not.
 *
 * - Header and universal: the hen and the FlockNerd wordmark over a row of chart bars. No other text.
 * - Search results: a caption on the left and a raw iPhone capture in a bezel on the right. The caption is that
 *   shot's own headline and sub-line from `captions.ts`, so there is no extra copy to keep in step.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { escapeHtml, headlineHtml, SHOTS } from "./captions";
import { captionFonts, launchBrowser, pngSize } from "./render";

const HERE = import.meta.dir;
const OUT = join(HERE, "creative");
const LAYERS = join(HERE, "..", "assets", "icon", "layers");

/** The raw iPhone capture the search results image shows. */
export const SEARCH_SHOT = "02-trends";

type Box = { x: number; y: number; width: number; height: number };
export type Asset = { file: string; width: number; height: number; safe: Box; type: "png" | "jpeg" };

export const ASSETS = {
  header: { file: "product-page-header.png", width: 3840, height: 1646, safe: { x: 1097, y: 493, width: 1646, height: 661 }, type: "png" },
  search: { file: "search-results.jpg", width: 3840, height: 2560, safe: { x: 836, y: 765, width: 2168, height: 1030 }, type: "jpeg" },
  universal: { file: "universal.png", width: 5244, height: 2950, safe: { x: 1921, y: 660, width: 1402, height: 962 }, type: "png" },
} as const satisfies Record<string, Asset>;

// Homestead tokens (packages/shared/src/theme.ts).
const GROUND = "#385968";
const TONE = "#436a7b"; // one step off the ground, for the bars and the egg
const ACTION = "#e9c46a";
const WARM = "#cd7660";
const MUTED = "#d5e3e0";
const EGG = "M50 2C76 2 96 44 96 78c0 30-20 50-46 50S4 108 4 78C4 44 24 2 50 2Z";

/**
 * A bottom-anchored row of rounded bars like the app's charts. Bars stay low across the middle of the canvas, where
 * the lockup sits, and climb toward the edges. One bar takes the action color and one the warm color.
 */
export function bars(width: number, height: number, count: number, tallest: number, lowest: number, action: number, warm: number): string {
  const gap = 0.28;
  const barWidth = width / (count + (count - 1) * gap);
  let rects = "";
  for (let i = 0; i < count; i++) {
    const x = i * barWidth * (1 + gap);
    const edge = Math.min(1, Math.abs((x + barWidth / 2) / width - 0.5) / 0.5); // 0 at the centre, 1 at an edge
    const wobble = (Math.sin(i * 2.3) + Math.sin(i * 0.9 + 1)) * 0.07;
    const rise = (Math.max(0, edge - 0.42) / 0.58) ** 1.35;
    const h = Math.max(lowest * 0.8, lowest + (tallest - lowest) * rise + wobble * tallest * (0.35 + 0.65 * edge));
    const fill = i === action ? ACTION : i === warm ? WARM : TONE;
    rects += `<rect x="${x.toFixed(0)}" y="${(height - h).toFixed(0)}" width="${barWidth.toFixed(0)}" height="${(h + 80).toFixed(0)}" rx="${(barWidth * 0.16).toFixed(0)}" fill="${fill}"/>`;
  }
  return `<svg class="bars" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">${rects}</svg>`;
}

/** The hen from the icon's four layers, cropped to the artwork (it spans 236,160 to 788,866 on the 1024 canvas). */
function hen(heightPx: number): string {
  const k = heightPx / 706;
  const layers = ["1-head", "2-comb", "3-face", "4-glasses"]
    .map((name) => {
      const path = join(LAYERS, name, `${name}.svg`);
      if (!existsSync(path)) throw new Error(`Icon layer not found: ${path}`);
      return `<img src="${pathToFileURL(path).href}" alt="" style="position:absolute;left:${-236 * k}px;top:${-160 * k}px;width:${1024 * k}px;height:${1024 * k}px">`;
    })
    .join("");
  return `<div class="hen keep"><div style="position:relative;overflow:hidden;width:${552 * k}px;height:${heightPx}px">${layers}</div></div>`;
}

function page(body: string, css: string): string {
  const fonts = captionFonts();
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><style>
@font-face { font-family: "Bricolage Grotesque"; font-weight: 800; src: url("${fonts.headline}") format("truetype"); }
@font-face { font-family: "Instrument Sans"; font-weight: 500; src: url("${fonts.sub}") format("truetype"); }
* { box-sizing: border-box; margin: 0; }
html, body { width: 100vw; height: 100vh; overflow: hidden; }
body { position: relative; background: ${GROUND}; -webkit-font-smoothing: antialiased; }
.bars { position: absolute; left: 0; top: 0; }
.hen { filter: drop-shadow(0 26px 54px rgba(10, 24, 31, 0.35)); }
.word { font-family: "Bricolage Grotesque", sans-serif; font-weight: 800; line-height: 1; letter-spacing: -0.03em; color: #fff; white-space: nowrap; }
.word em { font-style: normal; color: ${ACTION}; }
${css}
</style></head><body>${body}</body></html>`;
}

const lockupBox = (safe: Box) => `left:${safe.x}px;top:${safe.y}px;width:${safe.width}px;height:${safe.height}px`;
const WORDMARK = `<div class="word keep">Flock<em>Nerd</em></div>`;

function headerHtml(): string {
  const a = ASSETS.header;
  return page(
    `${bars(a.width, a.height, 34, 1180, 250, 29, 4)}<div class="lockup" style="${lockupBox(a.safe)}">${hen(540)}${WORDMARK}</div>`,
    `.lockup { position: absolute; display: flex; align-items: center; justify-content: center; gap: 76px; } .word { font-size: 214px; }`,
  );
}

function universalHtml(): string {
  const a = ASSETS.universal;
  return page(
    `${bars(a.width, a.height, 40, 2000, 560, 34, 5)}<div class="lockup" style="${lockupBox(a.safe)}">${hen(600)}${WORDMARK}</div>`,
    `.lockup { position: absolute; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 56px; } .word { font-size: 270px; }`,
  );
}

function searchHtml(): string {
  const a = ASSETS.search;
  const shot = SHOTS.find((s) => s.id === SEARCH_SHOT);
  if (!shot) throw new Error(`No shot "${SEARCH_SHOT}" in captions.ts`);
  const raw = join(HERE, "raw", "iphone", `${shot.id}.png`);
  if (!existsSync(raw)) throw new Error(`Missing raw screenshot (run capture.sh first): ${raw}`);
  return page(
    `<svg class="halo" viewBox="0 0 100 130" aria-hidden="true"><path d="${EGG}"/></svg>
<svg class="dot" viewBox="0 0 100 130" aria-hidden="true"><path d="${EGG}"/></svg>
<div class="text" style="left:${a.safe.x + 40}px;top:${a.safe.y}px;height:${a.safe.height}px">
  <h1 class="headline keep">${headlineHtml(shot)}</h1><p class="sub keep">${escapeHtml(shot.sub)}</p>
</div>
<div class="device"><img class="shot" src="${pathToFileURL(raw).href}" alt=""></div>`,
    `.halo { position: absolute; left: 1690px; top: 120px; width: 1640px; fill: ${TONE}; }
.dot { position: absolute; left: 2870px; top: 330px; width: 300px; fill: ${ACTION}; transform: rotate(16deg); }
.text { position: absolute; width: 1120px; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; }
.headline { font-family: "Bricolage Grotesque", sans-serif; font-weight: 800; font-size: 176px; line-height: 1.02; letter-spacing: -0.025em; color: #fff; }
.headline em { font-style: normal; color: ${ACTION}; }
.sub { margin-top: 52px; font-family: "Instrument Sans", sans-serif; font-weight: 500; font-size: 70px; line-height: 1.25; color: ${MUTED}; }
/* The phone starts above the safe area and runs below it: its top and bottom may be cropped, the chart may not. */
.device { position: absolute; left: 2056px; top: 470px; padding: 22px; border-radius: 136px; background: #16242b;
  box-shadow: 0 60px 160px rgba(10, 24, 31, 0.5), 0 12px 36px rgba(10, 24, 31, 0.5); }
.shot { display: block; width: 900px; border-radius: 114px; }`,
  );
}

/** A JPEG's pixel size, from its first start-of-frame segment. */
export function jpegSize(path: string): { width: number; height: number } {
  const b = readFileSync(path);
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) throw new Error(`Not a JPEG: ${path}`);
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) throw new Error(`Bad JPEG segment in ${path}`);
    if (b[i + 1] === 0xff) {
      i++; // fill byte before a marker
      continue;
    }
    const marker = b[i + 1]!;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
      return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`No frame header in ${path}`);
}

async function main() {
  const jobs: [Asset, string][] = [
    [ASSETS.header, headerHtml()],
    [ASSETS.search, searchHtml()],
    [ASSETS.universal, universalHtml()],
  ];
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const work = mkdtempSync(join(tmpdir(), "flocknerd-creative-"));
  const browser = await launchBrowser();
  try {
    for (const [asset, html] of jobs) {
      const htmlPath = join(work, `${asset.file}.html`);
      writeFileSync(htmlPath, html);
      const page = await browser.newPage({ viewport: { width: asset.width, height: asset.height }, deviceScaleFactor: 1 });
      await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
      const check = await page.evaluate(async (safe) => {
        // The header and universal assets set no Instrument Sans text, so ask for both faces instead of waiting on use.
        await Promise.all([document.fonts.load('800 10px "Bricolage Grotesque"'), document.fonts.load('500 10px "Instrument Sans"')]);
        await document.fonts.ready;
        const images = [...document.querySelectorAll("img")];
        await Promise.all(images.map((img) => img.complete || new Promise((r) => img.addEventListener("load", r, { once: true }))));
        // Everything marked .keep must sit inside the art safe area.
        const outside = [...document.querySelectorAll(".keep")]
          .map((el) => ({ name: el.className, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.left < safe.x || r.top < safe.y || r.right > safe.x + safe.width || r.bottom > safe.y + safe.height)
          .map(({ name, r }) => `${name} (${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)})`);
        return {
          fonts: document.fonts.check('800 10px "Bricolage Grotesque"') && document.fonts.check('500 10px "Instrument Sans"'),
          images: images.every((img) => img.naturalWidth > 0),
          outside,
        };
      }, asset.safe);
      if (!check.fonts) throw new Error(`${asset.file}: the fonts did not load`);
      if (!check.images) throw new Error(`${asset.file}: an image did not load`);
      if (check.outside.length > 0) throw new Error(`${asset.file}: outside the art safe area: ${check.outside.join("; ")}`);

      const out = join(OUT, asset.file);
      await page.screenshot(asset.type === "jpeg" ? { path: out, type: "jpeg", quality: 92 } : { path: out, type: "png" });
      await page.close();

      const got = asset.type === "jpeg" ? jpegSize(out) : pngSize(out);
      if (got.width !== asset.width || got.height !== asset.height)
        throw new Error(`${asset.file}: rendered ${got.width}x${got.height}, expected ${asset.width}x${asset.height}`);
      console.log(`${out}  ${got.width}x${got.height}`);
    }
  } finally {
    await browser.close();
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
