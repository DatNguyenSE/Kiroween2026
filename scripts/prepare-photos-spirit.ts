/**
 * Prepare the spirit board photographs (Dread flow, rituals-contract.md "Spirit board sprint" and
 * "Image policy"). Real photos from Pexels (Pexels License), recorded in docs/attributions/spirit.md.
 *
 *   npx tsx scripts/prepare-photos-spirit.ts
 *
 * Reads the full-size originals from PHOTO_SOURCE_DIR (default `.local-shots/photo-src/spirit`, ignored by
 * Git) and writes WebP files to public/photo/spirit:
 *
 *   table.webp       the dark table under the board: an old scratched plank, graded to the garden-dread night
 *                    (navy, nearly colorless, black corners)
 *   board.webp       the board itself, wide layout (10:7): the same plank, burnished amber-brown, scratches kept
 *   board-tall.webp  the board, narrow layout (10:14.5): a tall crop of the same plank, same grade
 *   planchette.webp  the planchette wood: a darker, warmer crop of the plank (square)
 *   candle.webp      a tallow candle body with its wax drips, cut out with a feathered alpha mask, graded to old
 *                    ivory lit from the top (the flame is drawn in code so it can lean and go out)
 *   smoke.webp       real incense smoke on black, gray, softened, for a screen blend
 *
 * The engraved letters, sun, moon, burned edges, flames and the glass eye are drawn in code over these.
 */
import fs from "node:fs";
import path from "node:path";
import sharp, { type Sharp } from "sharp";

const SRC = process.env.PHOTO_SOURCE_DIR ?? path.join(".local-shots", "photo-src", "spirit");
const OUT = path.join("public", "photo", "spirit");
const MAX_BYTES = 350 * 1024;

interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}
type Grade = "table" | "board" | "planchette" | "candle" | "smoke";
interface Job {
  out: string;
  source: string;
  crop: Crop;
  size: [number, number];
  grade: Grade;
  /** Rotate the source by this many degrees before cropping. */
  rotate?: number;
  /** Feathered cutout: polygon in output fractions, written as the alpha channel. */
  cutout?: { polygon: Array<[number, number]>; feather: number };
}

const WOOD = "wood-28101667.jpg";
const CANDLE = "candle-39572248.jpg";
const SMOKE = "smoke-11230057.jpg";

/** The candle body, its tilt followed: wax lip at the top, slightly narrower at the right foot. */
const CANDLE_BODY: Array<[number, number]> = [
  [0.15, 0.045],
  [0.3, 0.03],
  [0.5, 0.022],
  [0.75, 0.028],
  [0.95, 0.045],
  [0.945, 0.3],
  [0.935, 0.5],
  [0.91, 0.75],
  [0.89, 0.995],
  [0.03, 0.995],
  [0.05, 0.75],
  [0.08, 0.5],
  [0.12, 0.25],
];

const JOBS: Job[] = [
  { out: "table.webp", source: WOOD, crop: { x: 0, y: 0, w: 1, h: 1 }, size: [1600, 1067], grade: "table" },
  { out: "board.webp", source: WOOD, crop: { x: 0.17, y: 0.007, w: 0.648, h: 0.68 }, size: [1400, 980], grade: "board" },
  // The tall board: a narrow slice of the same plank, the grain still running across it.
  { out: "board-tall.webp", source: WOOD, crop: { x: 0.18, y: 0, w: 0.46, h: 1 }, size: [800, 1160], grade: "board" },
  { out: "planchette.webp", source: WOOD, crop: { x: 0.3, y: 0.12, w: 0.3, h: 0.45 }, size: [600, 600], grade: "planchette" },
  {
    out: "candle.webp",
    source: CANDLE,
    crop: { x: 0.611, y: 0.653, w: 0.198, h: 0.308 },
    size: [300, 700],
    grade: "candle",
    cutout: { polygon: CANDLE_BODY, feather: 0.012 },
  },
  { out: "smoke.webp", source: SMOKE, crop: { x: 0.1, y: 0, w: 0.8, h: 1 }, size: [800, 875], grade: "smoke" },
];

function svg(w: number, h: number, body: string): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);
}

function vignette(w: number, h: number, inner: number, edge: string, cx = 0.5, cy = 0.5): Buffer {
  return svg(
    w,
    h,
    `<defs><radialGradient id="v" cx="${cx}" cy="${cy}" r="0.75"><stop offset="${inner}" stop-color="#fff"/><stop offset="1" stop-color="${edge}"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#v)"/>`,
  );
}

function vertical(w: number, h: number, top: string, mid: string, bottom: string): Buffer {
  return svg(
    w,
    h,
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="0.5" stop-color="${mid}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>`,
  );
}

async function graded(input: Sharp, grade: Grade, w: number, h: number): Promise<Sharp> {
  switch (grade) {
    case "table":
      // The garden-dread night: navy, nearly colorless, sunk to black at the edges; the grain still reads.
      return input
        .modulate({ saturation: 0.3, brightness: 0.85 })
        .recomb([
          [0.72, 0.1, 0.05],
          [0.06, 0.8, 0.1],
          [0.1, 0.2, 1.08],
        ])
        .linear(1.2, -12)
        .composite([
          { input: vertical(w, h, "#7a82aa", "#9aa0c4", "#6a6f92"), blend: "multiply" },
          { input: vignette(w, h, 0.3, "#08080e"), blend: "multiply" },
        ]);
    case "board":
      // Burnished old wood under candlelight: amber-brown, lower saturation, deep but readable, scratches kept.
      return input
        .modulate({ saturation: 0.62, brightness: 0.62 })
        .recomb([
          [1.02, 0.1, 0],
          [0.04, 0.84, 0.02],
          [0, 0.06, 0.6],
        ])
        .linear(1.22, -18)
        .composite([{ input: vignette(w, h, 0.35, "#3a2a24"), blend: "multiply" }]);
    case "planchette":
      return input
        .modulate({ saturation: 0.55, brightness: 0.45 })
        .recomb([
          [1.0, 0.1, 0],
          [0.04, 0.8, 0.02],
          [0, 0.06, 0.55],
        ])
        .linear(1.3, -20);
    case "candle":
      // Old tallow, not neon wax: drained of the yellow, lit warm at the lip by the flame, dark at the foot.
      return input
        .modulate({ saturation: 0.22, brightness: 0.8 })
        .recomb([
          [0.92, 0.1, 0.02],
          [0.08, 0.8, 0.06],
          [0.06, 0.16, 0.66],
        ])
        // Pull the specks and the drip shadows out of the soft photo.
        .linear(1.5, -60)
        .sharpen({ sigma: 1.2 })
        .composite([{ input: vertical(w, h, "#fff3e2", "#b4a49a", "#3a3036"), blend: "multiply" }]);
    case "smoke":
      // Gray smoke on pure black, softened so it reads as haze over the table, not a sculpture.
      // Blacks crushed to zero so a screen blend leaves no box around it.
      return input.greyscale().blur(6).normalise().linear(1.8, -95).modulate({ brightness: 0.9 });
  }
}

async function cutOut(img: Sharp, cut: NonNullable<Job["cutout"]>, w: number, h: number): Promise<Sharp> {
  const pts = cut.polygon.map(([x, y]) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`).join(" ");
  const alpha = await sharp(
    svg(
      w,
      h,
      `<defs><filter id="s" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${(cut.feather * w).toFixed(1)}"/></filter></defs><rect width="100%" height="100%" fill="#000"/><polygon points="${pts}" fill="#fff" filter="url(#s)"/>`,
    ),
  )
    .greyscale()
    .linear(1.4, -0.3 * 255)
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const rgb = await img.removeAlpha().png().toBuffer();
  return sharp(rgb).joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } });
}

async function run(job: Job): Promise<void> {
  const src = path.join(SRC, job.source);
  if (!fs.existsSync(src)) throw new Error(`Missing source photo ${src}. Download it from the URL in docs/attributions/spirit.md, then run this script again.`);
  let base = sharp(src).rotate();
  if (job.rotate) base = sharp(await base.toBuffer()).rotate(job.rotate);
  const original = await base.toBuffer();
  const meta = await sharp(original).metadata();
  const W = meta.width ?? 0;
  const H = meta.height ?? 0;
  const [w, h] = job.size;
  const region = {
    left: Math.round(job.crop.x * W),
    top: Math.round(job.crop.y * H),
    width: Math.min(W - Math.round(job.crop.x * W), Math.round(job.crop.w * W)),
    height: Math.min(H - Math.round(job.crop.y * H), Math.round(job.crop.h * H)),
  };
  const cropped = await sharp(original).extract(region).resize(w, h, { fit: "cover" }).toBuffer();
  // Flatten between grade and cutout: sharp applies only one composite per pipeline.
  let img = sharp(await (await graded(sharp(cropped), job.grade, w, h)).png().toBuffer());
  if (job.cutout) img = await cutOut(img, job.cutout, w, h);
  const file = path.join(OUT, job.out);
  let quality = 80;
  let bytes = 0;
  for (;;) {
    await img.clone().webp({ quality, effort: 6, smartSubsample: true }).toFile(file);
    bytes = fs.statSync(file).size;
    if (bytes <= MAX_BYTES || quality <= 60) break;
    quality -= 4;
  }
  if (bytes > MAX_BYTES) throw new Error(`${job.out} is ${Math.round(bytes / 1024)} KB, over the 350 KB limit. Reduce its size and run again.`);
  console.log(`${job.out.padEnd(16)} ${w}x${h}  q${quality}  ${Math.round(bytes / 1024)} KB  from ${job.source}`);
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.env.PHOTO_ONLY?.split(",").filter(Boolean);
  for (const job of JOBS) if (!only || only.some((o) => job.out.includes(o))) await run(job);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
