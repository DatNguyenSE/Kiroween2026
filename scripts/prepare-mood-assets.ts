/**
 * Prepare the Wish and Dread icon images (Requirements 30 and 31, design.md "Assets").
 *
 *   MOOD_SOURCE_DIR="G:/Kiroween image" npx tsx scripts/prepare-mood-assets.ts
 *
 * Reads the team's source images, removes the white (or black) background, scales each to fit
 * 512 px (more for fine line art), and writes WebP files with real transparency to public/mood/wish and public/mood/dread.
 * Dread silhouettes are written as black shapes on transparency so CSS can tint them with
 * `mask-image`. Spawns ffmpeg without a shell.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import ffmpegPath from "ffmpeg-static";

/** How to cut the subject out of its background. */
type Cut =
  | "keep" // already transparent
  | "white-key" // colored subject on a white background
  | "dark-shape" // black shape on white: alpha comes from darkness
  | "light-shape" // white lines on black: alpha comes from brightness
  | "black-key"; // full-colour subject on a black background

interface Asset {
  source: string;
  out: string;
  cut: Cut;
  /** Optional ffmpeg crop applied first, to drop empty margins. */
  crop?: string;
  /** Longest side in pixels. Fine line art needs more than the default 512. */
  max?: number;
}

const ASSETS: Asset[] = [
  { source: "balloon.png", out: "wish/balloon.webp", cut: "keep" },
  { source: "heart.png", out: "wish/heart.webp", cut: "white-key" },
  { source: "bí ngô vui.png", out: "wish/pumpkin.webp", cut: "white-key" },
  { source: "ghost.png", out: "dread/ghost.webp", cut: "dark-shape" },
  { source: "bat.png", out: "dread/bat.webp", cut: "dark-shape" },
  { source: "Screenshot 2026-11-28 234429.png", out: "dread/witch-cat.webp", cut: "dark-shape" },
  // The landing hero scene: one garden by day and the same place as a graveyard by night. Generated with
  // Canva AI by the team, the Dread one from the Wish one as a reference, then scaled to the same 2:1 size.
  { source: "canva-garden-wish.png", out: "scene/garden-wish.webp", cut: "keep", crop: "scale=2000:1000", max: 2000 },
  { source: "canva-garden-dread.png", out: "scene/garden-dread.webp", cut: "keep", crop: "scale=2000:1000", max: 2000 },
  // The three example banners, each a Wish scene and its Dread twin (Canva AI, the hero garden as the style
  // reference, then the Wish banner as the reference for its Dread twin). Props on the right, room for words left.
  { source: "canva-ex-anniv-wish.png", out: "scene/ex-anniv-wish.webp", cut: "keep", crop: "scale=1600:800", max: 1600 },
  { source: "canva-ex-anniv-dread.png", out: "scene/ex-anniv-dread.webp", cut: "keep", crop: "scale=1600:800", max: 1600 },
  { source: "canva-ex-bday-wish.png", out: "scene/ex-bday-wish.webp", cut: "keep", crop: "scale=1200:675", max: 1200 },
  { source: "canva-ex-bday-dread.png", out: "scene/ex-bday-dread.webp", cut: "keep", crop: "scale=1200:675", max: 1200 },
  { source: "canva-ex-grad-wish.png", out: "scene/ex-grad-wish.webp", cut: "keep", crop: "scale=1200:675", max: 1200 },
  { source: "canva-ex-grad-dread.png", out: "scene/ex-grad-dread.webp", cut: "keep", crop: "scale=1200:675", max: 1200 },
  // The haunted letter for Dread cards. Generated with Canva AI (Magic Media) by the team.
  { source: "canva-letter-dread.png", out: "dread/letter.webp", cut: "black-key", crop: "crop=1426:2080:166:142", max: 900 },
];

const fit = (max: number) => `scale='min(${max},iw)':'min(${max},ih)':force_original_aspect_ratio=decrease`;
/** Composite the input over an opaque white canvas of the same size. Ends with a filter chain ready for more filters. */
const ON_WHITE = "[0:v]format=rgba[fg];color=white,format=rgba[bgc];[bgc][fg]scale2ref[bg][fg2];[bg][fg2]overlay=format=auto,";

function filterFor(a: Asset): string[] {
  const FIT = fit(a.max ?? 512);
  const crop = a.crop ? `${a.crop},` : "";
  switch (a.cut) {
    case "keep":
      return ["-vf", `${crop}format=rgba,${FIT}`];
    case "white-key":
      return ["-vf", `${crop}format=rgba,colorkey=0xFFFFFF:0.10:0.06,${FIT}`];
    case "dark-shape":
      // Flatten onto white (some sources are already transparent), then black where the source is dark and
      // transparent where it is white; soft edges are kept.
      return ["-filter_complex", `${ON_WHITE}${crop}format=gray,lut=c0='if(gt(val,225),255,val*255/225)',negate,${FIT},split[a][b];[b]lutrgb=r=0:g=0:b=0,format=rgb24[c];[c][a]alphamerge,format=rgba`];
    case "black-key":
      return ["-vf", `${crop}format=rgba,colorkey=0x000000:0.10:0.08,${FIT}`];
    case "light-shape":
      return ["-filter_complex", `[0:v]${crop}format=gray,lut=c0='if(lt(val,48),0,val)',${FIT},split[a][b];[b]lutrgb=r=255:g=255:b=255,format=rgb24[c];[c][a]alphamerge,format=rgba`];
  }
}
const sourceDir = process.env.MOOD_SOURCE_DIR;
if (!sourceDir) {
  console.error("Set MOOD_SOURCE_DIR to the folder with the team's source images, then run again.");
  process.exit(1);
}
if (!ffmpegPath) {
  console.error("ffmpeg-static has no binary for this platform. Reinstall dependencies with npm ci.");
  process.exit(1);
}

let failed = 0;
for (const a of ASSETS) {
  const src = path.join(sourceDir, a.source);
  const dest = path.join(process.cwd(), "public", "mood", a.out);
  if (!fs.existsSync(src)) {
    console.error(`FAIL ${a.out}: source ${a.source} not found in MOOD_SOURCE_DIR.`);
    failed++;
    continue;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const r = spawnSync(
    ffmpegPath,
    ["-v", "error", "-y", "-i", src, ...filterFor(a), "-frames:v", "1", "-c:v", "libwebp", "-lossless", "0", "-quality", "90", dest],
    { encoding: "utf8" },
  );
  if (r.status !== 0) {
    console.error(`FAIL ${a.out}: ffmpeg could not convert ${a.source}. ${r.stderr.trim()}`);
    failed++;
    continue;
  }
  console.log(`OK   ${a.out}  (${Math.round(fs.statSync(dest).size / 1024)} KB)`);
}
process.exit(failed ? 1 : 0);
