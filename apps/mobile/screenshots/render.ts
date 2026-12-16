/**
 * Renders the App Store screenshots: each raw Simulator capture in `raw/{iphone,ipad}/NN-name.png` goes in a device
 * bezel under its caption at the exact store size, into `out/{iphone,ipad}/NN-name.png`.
 *
 *   bun screenshots/render.ts            # both devices
 *   bun screenshots/render.ts ipad       # one device
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

import { type Device, escapeHtml, headlineHtml, SHOTS, STORE_SIZES } from "./captions";

const HERE = import.meta.dir;
const RAW = join(HERE, "raw");
const OUT = join(HERE, "out");

/** The app's own font files, resolved from apps/mobile so a hoisted node_modules works too. */
function fontUrl(pkg: string, file: string): string {
  const root = dirname(createRequire(join(HERE, "..", "package.json")).resolve(`${pkg}/package.json`));
  const path = join(root, file);
  if (!existsSync(path)) throw new Error(`Font not found: ${path}`);
  return pathToFileURL(path).href;
}

/** Playwright's own Chromium, or the browser at `CHROME_PATH` if that is set. */
export const launchBrowser = () =>
  chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});

/** The app's caption fonts as file URLs, for the `{{…_FONT}}` slots. */
export const captionFonts = () => ({
  headline: fontUrl("@expo-google-fonts/bricolage-grotesque", "800ExtraBold/BricolageGrotesque_800ExtraBold.ttf"),
  sub: fontUrl("@expo-google-fonts/instrument-sans", "500Medium/InstrumentSans_500Medium.ttf"),
  eyebrow: fontUrl("@expo-google-fonts/instrument-sans", "600SemiBold/InstrumentSans_600SemiBold.ttf"),
});

/** A PNG's pixel size, from its IHDR chunk. */
export function pngSize(path: string): { width: number; height: number } {
  const b = readFileSync(path);
  if (b.length < 24 || b.toString("latin1", 12, 16) !== "IHDR") throw new Error(`Not a PNG: ${path}`);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

async function main() {
  const arg = process.argv[2];
  if (arg !== undefined && arg !== "iphone" && arg !== "ipad") throw new Error(`Unknown device "${arg}" (iphone or ipad)`);
  const devices: Device[] = arg ? [arg] : ["iphone", "ipad"];

  const jobs = devices.flatMap((device) =>
    SHOTS.filter((s) => s.device.includes(device)).map((shot) => ({
      device,
      shot,
      raw: join(RAW, device, `${shot.id}.png`),
      out: join(OUT, device, `${shot.id}.png`),
    })),
  );
  const missing = jobs.filter((j) => !existsSync(j.raw)).map((j) => j.raw);
  if (missing.length > 0) throw new Error(`Missing raw screenshots (run capture.sh first):\n  ${missing.join("\n  ")}`);

  const fonts = captionFonts();
  const template = readFileSync(join(HERE, "template.html"), "utf8")
    .replace("{{HEADLINE_FONT}}", () => fonts.headline)
    .replace("{{SUB_FONT}}", () => fonts.sub)
    .replace("{{EYEBROW_FONT}}", () => fonts.eyebrow);

  // Only this run's shots end up in out/<device>, so a dropped or renumbered shot is never uploaded by mistake.
  for (const device of devices) rmSync(join(OUT, device), { recursive: true, force: true });

  const work = mkdtempSync(join(tmpdir(), "flocknerd-shots-"));
  const browser = await launchBrowser();
  try {
    for (const { device, shot, raw, out } of jobs) {
      const size = STORE_SIZES[device];
      const html = template
        .replace("{{DEVICE}}", () => device)
        .replace("{{GROUND}}", () => shot.ground)
        .replace("{{EYEBROW}}", () => escapeHtml(shot.eyebrow))
        .replace("{{HEADLINE}}", () => headlineHtml(shot))
        .replace("{{SUB}}", () => escapeHtml(shot.sub))
        .replace("{{SHOT}}", () => pathToFileURL(raw).href);
      const htmlPath = join(work, `${device}-${shot.id}.html`);
      writeFileSync(htmlPath, html);

      const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1 });
      await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
      const check = await page.evaluate(async () => {
        await document.fonts.ready;
        const img = document.querySelector<HTMLImageElement>("img.shot")!;
        if (!img.complete) await new Promise((r) => img.addEventListener("load", r, { once: true }));
        const lines = (sel: string) => {
          const el = document.querySelector(sel)!;
          const style = getComputedStyle(el);
          const text = el.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
          return Math.round(text / parseFloat(style.lineHeight));
        };
        return {
          fonts:
            document.fonts.check('800 10px "Bricolage Grotesque"') &&
            document.fonts.check('500 10px "Instrument Sans"') &&
            document.fonts.check('600 10px "Instrument Sans"'),
          eyebrowLines: lines(".eyebrow"),
          image: img.naturalWidth > 0,
          headlineLines: lines(".headline"),
          subLines: lines(".sub"),
        };
      });
      const where = `${device}/${shot.id}`;
      if (!check.fonts) throw new Error(`${where}: the caption fonts did not load`);
      if (!check.image) throw new Error(`${where}: the raw screenshot did not load`);
      if (check.eyebrowLines > 1) throw new Error(`${where}: the eyebrow wraps`);
      if (check.headlineLines > 2 || check.subLines > 2)
        throw new Error(`${where}: caption runs past 2 lines (headline ${check.headlineLines}, sub ${check.subLines})`);

      mkdirSync(dirname(out), { recursive: true });
      await page.screenshot({ path: out, type: "png" });
      await page.close();

      const got = pngSize(out);
      if (got.width !== size.width || got.height !== size.height)
        throw new Error(`${where}: rendered ${got.width}x${got.height}, expected ${size.width}x${size.height}`);
      console.log(`${out}  ${got.width}x${got.height}  (${size.displayType})`);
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
