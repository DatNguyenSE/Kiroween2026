/**
 * Prepare the Christmas photographs (Requirement 36 card art and the Unwrap ritual, rituals-contract.md
 * "Image policy"). Real photos from Pexels (Pexels License), recorded in docs/attributions/christmas.md.
 *
 *   npx tsx scripts/prepare-photos-christmas.ts
 *
 * Reads the full-size originals from PHOTO_SOURCE_DIR (default `.local-shots/photo-src`, ignored by Git),
 * crops each to its stage composition, grades the set as one world and writes WebP files to
 * public/photo/christmas. Every Dread file is the SAME crop as its Wish twin, graded for a cold night.
 *
 *   letter-wish.webp  the card on the table, among cones and stars (the Christmas letter, 9:16)
 *   letter-dread.webp the same, after the fire: ash and sepia, the paper charred along a ragged edge
 *   gift.webp         the wrapped gift by the tree (the ritual's wait step, both moods, 9:16)
 *   box-wish.webp     the same gift opened under the paper: lid with the twine bow lifted off, open box
 *                     (Wish reward, 9:16). The red lid is recolored to the gift's teal-green paper
 *   box-dread.webp    the same opened gift, pitch dark (Dread fake-out, 9:16)
 *   scare.webp        the Santa statue in black and red (the Card_Jumpscare, 100:130)
 *
 * Motion, snow, light and the eyes are drawn in code over these pictures.
 */
import fs from "node:fs";
import path from "node:path";
import sharp, { type Sharp } from "sharp";

const SRC = process.env.PHOTO_SOURCE_DIR ?? path.join(".local-shots", "photo-src");
const OUT = path.join("public", "photo", "christmas");
const MAX_BYTES = 350 * 1024;

/** A crop in fractions of the source image. */
interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Grade = "warm" | "char" | "drained" | "blood";

interface Job {
  out: string;
  source: string;
  crop: Crop;
  size: [number, number];
  grade: Grade;
  /** Center of the light pool kept in the vignette, in fractions of the output. */
  focus?: [number, number];
  /** "gift": turn the red lid into the gift's teal-green paper and the pink lining into warm cream. */
  recolor?: "gift";
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Make the opened box the same gift as the wrapped one in gift.webp: the red lid takes the teal-green of the
 * wrapping paper (sampled from gift.webp, about rgb(64, 104, 98)) and keeps its own light and weave; the pink
 * lining turns to warm cream. The twine and the dark wood are left alone (their hue is orange-brown).
 */
async function recolorGift(input: Sharp): Promise<Sharp> {
  const { data, info } = await input.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 3);
  // The open box as a quad in output fractions (measured on box-wish.webp). Inside it, above the lid's top
  // edge, everything is lining, even the red reflection of the lid on the inner wall.
  const quad: [number, number][] = [
    [0.182, 0.353],
    [0.667, 0.246],
    [0.851, 0.515],
    [0.366, 0.622],
  ];
  const inQuad = (x: number, y: number) => {
    let inside = false;
    for (let i = 0, j = quad.length - 1; i < quad.length; j = i++) {
      const [xi, yi] = quad[i];
      const [xj, yj] = quad[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  for (let p = 0, q = 0; p < data.length; p += info.channels, q += 3) {
    const px = (q / 3) % info.width;
    const fx = px / info.width;
    const fy = Math.floor(q / 3 / info.width) / info.height;
    const inBox = inQuad(fx, fy) && (fx > 0.5 || fy < 0.392 + 0.164 * fx);
    const r = data[p] / 255;
    const g = data[p + 1] / 255;
    const b = data[p + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    // Hue distance from pure red in degrees (red sits at 0 and 360).
    let h = 0;
    if (max - min > 0) {
      if (max === r) h = ((g - b) / (max - min)) % 6;
      else if (max === g) h = (b - r) / (max - min) + 2;
      else h = (r - g) / (max - min) + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    const dist = Math.min(h, 360 - h);
    const redness = (1 - smooth(9, 17, dist)) * (h > 180 || h < 17 ? 1 : 0);
    // The lid: saturated red. The lining: pale, weakly saturated pink.
    const lid = inBox ? 0 : redness * smooth(0.42, 0.6, sat) * smooth(0.06, 0.16, max);
    const lining = inBox ? (1 - smooth(30, 45, dist)) * smooth(0.04, 0.12, sat) : redness * (1 - smooth(0.42, 0.6, sat)) * smooth(0.06, 0.16, sat) * smooth(0.45, 0.7, max);
    const v = max;
    // Teal-green paper with the lid's own brightness: its light, shadow and weave stay.
    const tr = v * 0.43;
    const tg = v * 0.7;
    const tb = v * 0.64;
    // Warm cream lining: brightness kept, the pink cast removed.
    const l = 0.3 * r + 0.59 * g + 0.11 * b;
    const cr = Math.min(1, l * 1.04 + 0.02);
    const cg = Math.min(1, l * 0.97 + 0.01);
    const cb = l * 0.84;
    const k = Math.min(1, lid + lining);
    const mr = lid * tr + lining * cr;
    const mg = lid * tg + lining * cg;
    const mb = lid * tb + lining * cb;
    out[q] = Math.round(255 * (r * (1 - k) + mr));
    out[q + 1] = Math.round(255 * (g * (1 - k) + mg));
    out[q + 2] = Math.round(255 * (b * (1 - k) + mb));
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } });
}

// Crops: the letter card sits centered with its top near 20 % of the stage, so the opening text (y 0.36)
// lands on the paper. The gift sits low and centered; the box opening sits in the upper middle.
// The letter is zoomed in a little, so the paper is wider than the 80 % text column of the stage.
const LETTER: Crop = { x: 0.1795, y: 0.161, w: 0.5909, h: 0.7003 };
/** Where the paper lands in the letter output, in fractions (measured on letter-wish.webp). */
const PAPER = { x0: 0.091, y0: 0.167, x1: 0.916, y1: 0.765 };
const GIFT: Crop = { x: 0.03, y: 0, w: 0.84375, h: 1 };
// The opened gift (pexels-1303084, 5616 x 3744): the open box sits at about (0.52, 0.42) of the stage, under
// the light and the dark hole drawn by Unwrap.tsx; its twine-tied lid lies lower left, where the gift stood.
const BOX: Crop = { x: 0.3586, y: 0.0686, w: 0.3405, h: 0.9081 };
const SCARE: Crop = { x: 0.12, y: 0.12, w: 0.85, h: 0.7323 };

const JOBS: Job[] = [
  { out: "letter-wish.webp", source: "pexels-18709223.jpg", crop: LETTER, size: [900, 1600], grade: "warm", focus: [0.5, 0.42] },
  { out: "letter-dread.webp", source: "pexels-18709223.jpg", crop: LETTER, size: [900, 1600], grade: "char", focus: [0.5, 0.38] },
  { out: "gift.webp", source: "pexels-1681147.jpg", crop: GIFT, size: [900, 1600], grade: "warm", focus: [0.5, 0.62] },
  { out: "box-wish.webp", source: "pexels-1303084.jpg", crop: BOX, size: [900, 1600], grade: "warm", focus: [0.5, 0.45], recolor: "gift" },
  { out: "box-dread.webp", source: "pexels-1303084.jpg", crop: BOX, size: [900, 1600], grade: "drained", focus: [0.5, 0.42], recolor: "gift" },
  { out: "scare.webp", source: "pexels-10558445.jpg", crop: SCARE, size: [1000, 1300], grade: "blood", focus: [0.46, 0.5] },
];

/** A radial vignette as an SVG layer: white at the focus, `edge` gray at the corners (for multiply). */
function vignette(w: number, h: number, [fx, fy]: [number, number], inner: number, edge: string): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <defs><radialGradient id="v" cx="${fx}" cy="${fy}" r="0.78">
        <stop offset="${inner}" stop-color="#fff"/><stop offset="1" stop-color="${edge}"/>
      </radialGradient></defs>
      <rect width="100%" height="100%" fill="url(#v)"/>
    </svg>`,
  );
}

/** A flat color layer (for screen or multiply toning). */
function flat(w: number, h: number, color: string): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${color}"/></svg>`);
}

/**
 * The burn on the dark letter, for multiply: the table sinks into the dark, the paper edge is charred black
 * and ragged, a scorched brown band runs inside it, and the middle of the page stays readable for the blood
 * text. Ragged edges come from fractal noise displacing plain rectangles.
 */
function burnSvg(w: number, h: number, layer: "char" | "ember"): Buffer {
  // Shallow bites at the sides, where the text runs nearly as wide as the page; deeper at top and bottom.
  const ix = 8;
  const iy = 40;
  const x0 = PAPER.x0 * w + ix;
  const y0 = PAPER.y0 * h + iy;
  const pw = (PAPER.x1 - PAPER.x0) * w - 2 * ix;
  const ph = (PAPER.y1 - PAPER.y0) * h - 2 * iy;
  // A soft "distance from the edge" field (the blurred page) plus fractal noise, cut at fixed levels:
  // below m1 the paper is gone, m1 to m2 is the black char line, then brown scorch fading to clean paper.
  const thresh = (name: string, at: number, slope: number) =>
    `<feComponentTransfer in="fa" result="${name}"><feFuncA type="linear" slope="${slope}" intercept="${-at * slope}"/></feComponentTransfer>`;
  const merge =
    layer === "char"
      ? `<feFlood flood-color="#1e1511" result="table"/>
         <feFlood flood-color="#060302"/><feComposite in2="m1" operator="in" result="black"/>
         <feFlood flood-color="#4e2610"/><feComposite in2="m2" operator="in" result="brown"/>
         <feFlood flood-color="#a07a58"/><feComposite in2="m3" operator="in" result="tan"/>
         <feFlood flood-color="#ffffff"/><feComposite in2="m4" operator="in" result="white"/>
         <feMerge><feMergeNode in="table"/><feMergeNode in="black"/><feMergeNode in="brown"/><feMergeNode in="tan"/><feMergeNode in="white"/></feMerge>`
      : `<feFlood flood-color="#000000" result="none"/>
         <feComposite in="m1" in2="m2" operator="out" result="band"/>
         <feFlood flood-color="#5e2206"/><feComposite in2="band" operator="in"/><feGaussianBlur stdDeviation="1.6" result="glow"/>
         <feMerge><feMergeNode in="none"/><feMergeNode in="glow"/></feMerge>`;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <defs>
        <filter id="burn" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="58" result="field"/>
          <feTurbulence type="fractalNoise" baseFrequency="0.008" numOctaves="4" seed="9" result="n0"/>
          <feColorMatrix in="n0" type="matrix" values="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1" result="noise"/>
          <feComposite in="field" in2="noise" operator="arithmetic" k1="0" k2="1" k3="0.9" k4="-0.45" result="f"/>
          <feColorMatrix in="f" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0" result="fa"/>
          ${thresh("m1", 0.42, 40)}
          ${thresh("m2", 0.47, 40)}
          ${thresh("m3", 0.49, 10)}
          ${thresh("m4", 0.53, 5)}
          ${merge}
        </filter>
      </defs>
      <g filter="url(#burn)">
        <rect width="100%" height="100%" fill="#000"/>
        <rect x="${x0}" y="${y0}" width="${pw}" height="${ph}" fill="#fff"/>
      </g>
    </svg>`,
  );
}
const charLayer = (w: number, h: number) => burnSvg(w, h, "char");
const emberLayer = (w: number, h: number) => burnSvg(w, h, "ember");

/** Light from below: the top of the frame falls into shadow (for multiply). */
function underLight(w: number, h: number): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <defs><linearGradient id="u" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#262626"/><stop offset="0.42" stop-color="#ffffff"/><stop offset="1" stop-color="#c8c8c8"/>
      </linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#u)"/>
    </svg>`,
  );
}

/** Black, dried blood, red, and bone in the highest lights: the scare's tone curve. */
const BLOOD_STOPS: [number, [number, number, number]][] = [
  [0, [0, 0, 0]],
  [0.22, [14, 0, 2]],
  [0.45, [92, 4, 10]],
  [0.68, [170, 18, 24]],
  [0.86, [222, 74, 58]],
  [1, [246, 214, 196]],
];

function bloodTone(l: number): [number, number, number] {
  for (let i = 1; i < BLOOD_STOPS.length; i++) {
    const [b, cb] = BLOOD_STOPS[i];
    const [a, ca] = BLOOD_STOPS[i - 1];
    if (l <= b) {
      const t = (l - a) / (b - a);
      return [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t];
    }
  }
  return BLOOD_STOPS[BLOOD_STOPS.length - 1][1];
}

/** Map every pixel's luminance through the blood tone curve, with contrast pushed into the shadows. */
async function toneMapBlood(input: Sharp): Promise<Sharp> {
  const { data, info } = await input.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 3);
  for (let p = 0, q = 0; p < data.length; p += info.channels, q += 3) {
    const l = (0.3 * data[p] + 0.59 * data[p + 1] + 0.11 * data[p + 2]) / 255;
    const c = Math.min(1, Math.max(0, (l - 0.1) / 0.82)) ** 1.25;
    const [r, g, b] = bloodTone(c);
    out[q] = r;
    out[q + 1] = g;
    out[q + 2] = b;
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } });
}

/** One grade per look. Every Wish file gets the same warm grade, so the set feels like one room. */
async function graded(input: Sharp, grade: Grade, w: number, h: number, focus: [number, number]): Promise<Sharp> {
  switch (grade) {
    case "warm":
      // Warm candlelight: a touch of amber, slightly softened saturation, a gentle vignette.
      return input
        .recomb([
          [1.05, 0.03, 0],
          [0.01, 1.0, 0.0],
          [0, 0.03, 0.88],
        ])
        .modulate({ saturation: 0.9 })
        .linear(1.05, -4)
        .composite([{ input: vignette(w, h, focus, 0.35, "#6b5a48"), blend: "multiply" }]);
    case "char": {
      // After the fire: the same table in the dark, drained to ash and sepia, the paper charred at its
      // ragged edge with a dying ember line, its middle left pale enough to carry the blood text.
      const base = await input
        .modulate({ saturation: 0.35, brightness: 0.84 })
        .recomb([
          [0.5, 0.42, 0.1],
          [0.4, 0.44, 0.08],
          [0.32, 0.38, 0.12],
        ])
        .linear(1.08, -6)
        .composite([
          { input: charLayer(w, h), blend: "multiply" },
          { input: emberLayer(w, h), blend: "screen" },
          { input: vignette(w, h, focus, 0.45, "#000000"), blend: "multiply" },
        ])
        .toBuffer();
      return sharp(base);
    }
    case "drained": {
      // The open box with the lights drained: almost black, the fairy lights reduced to cold dim beads.
      const base = await input
        .modulate({ saturation: 0.14, brightness: 0.36 })
        .recomb([
          [0.78, 0.08, 0.06],
          [0.05, 0.86, 0.1],
          [0.06, 0.12, 1.08],
        ])
        .linear(1.25, -22)
        .composite([
          { input: vignette(w, h, focus, 0.1, "#000000"), blend: "multiply" },
          { input: flat(w, h, "#070b18"), blend: "screen" },
        ])
        .toBuffer();
      return sharp(base);
    }
    case "blood": {
      // Black and red: lit from below, every tone mapped through black, dried blood, red and bone, and the
      // background drowned in black. The eyes are left dark; the Player lights them in code.
      const lit = await input
        .composite([
          { input: underLight(w, h), blend: "multiply" },
          { input: vignette(w, h, focus, 0.22, "#000000"), blend: "multiply" },
        ])
        .toBuffer();
      const toned = await toneMapBlood(sharp(lit));
      return sharp(await toned.png().toBuffer());
    }
  }
}

async function run(job: Job): Promise<void> {
  const src = path.join(SRC, job.source);
  if (!fs.existsSync(src)) throw new Error(`Missing source photo ${src}. Download it from the URL in docs/attributions/christmas.md, then run this script again.`);
  const meta = await sharp(src).metadata();
  const W = meta.width ?? 0;
  const H = meta.height ?? 0;
  const [w, h] = job.size;
  const region = {
    left: Math.round(job.crop.x * W),
    top: Math.round(job.crop.y * H),
    width: Math.min(W - Math.round(job.crop.x * W), Math.round(job.crop.w * W)),
    height: Math.min(H - Math.round(job.crop.y * H), Math.round(job.crop.h * H)),
  };
  let cropped = await sharp(src).rotate().extract(region).resize(w, h, { fit: "cover" }).toBuffer();
  if (job.recolor === "gift") cropped = await (await recolorGift(sharp(cropped))).png().toBuffer();
  const img = await graded(sharp(cropped), job.grade, w, h, job.focus ?? [0.5, 0.5]);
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
  console.log(`${job.out.padEnd(18)} ${w}x${h}  q${quality}  ${Math.round(bytes / 1024)} KB  from ${job.source} [${region.left},${region.top} ${region.width}x${region.height}]`);
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  // Optional filter: `npx tsx scripts/prepare-photos-christmas.ts box` builds only the files whose name starts with "box".
  const only = process.argv[2];
  for (const job of JOBS) if (!only || job.out.startsWith(only)) await run(job);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
