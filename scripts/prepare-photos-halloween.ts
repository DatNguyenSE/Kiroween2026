/**
 * Prepare the Halloween photographs (the Knock ritual and the Halloween Animated_Card art, Requirements
 * 36 and 41, rituals-contract.md "Image policy"). Real photos from Pexels (Pexels License), recorded in
 * docs/attributions/halloween.md.
 *
 *   npx tsx scripts/prepare-photos-halloween.ts
 *
 * Reads the full-size originals from PHOTO_SOURCE_DIR (default `.local-shots/photo-src`, ignored by Git),
 * crops each to its stage composition, grades the set as one world (navy night, amber pumpkin light) and
 * writes WebP files to public/photo/halloween. Every Dread file is the SAME crop as its Wish twin, graded
 * for a cold night.
 *
 *   door-wish.webp    the front door at dusk, lit lanterns and pumpkins, warm door glass (ritual wait, 9:16)
 *   door-dread.webp   the same door at night, the glass dark and every light out (Dread fake-out, 9:16)
 *   ghost.webp        a child in a sheet-ghost costume with a pumpkin candy bucket (Wish reward, 9:16)
 *   hall.webp         an empty dark corridor (Dread fake-out, 9:16)
 *   letter-wish.webp  a blank notepad among autumn leaves, candles and an old book (the letter, 9:16)
 *   letter-dread.webp the same, drained and cold (the dark letter, 9:16)
 *   web.webp          a dew-covered spider web on black, for a screen blend (3:2)
 *   scare.webp        a carved jack-o'-lantern behind cobwebs, black and ember red (Card_Jumpscare, 100:130)
 *
 * The letter photo has two paint brushes lying across the pad; they are retouched out (a median-filtered
 * copy of the paper, masked to the brushes), so the opening text sits on clean paper.
 * Light flicker, the door shake, blood and the eyes are drawn in code over these pictures.
 */
import fs from "node:fs";
import path from "node:path";
import sharp, { type Sharp } from "sharp";

const SRC = process.env.PHOTO_SOURCE_DIR ?? path.join(".local-shots", "photo-src");
const OUT = path.join("public", "photo", "halloween");
const MAX_BYTES = 350 * 1024;

/** A crop in fractions of the source image. */
interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Grade = "dusk" | "night" | "porch" | "cold" | "autumn" | "drained" | "web" | "ember";

interface Job {
  out: string;
  source: string;
  crop: Crop;
  size: [number, number];
  grade: Grade;
  /** Center of the light kept by the vignette, in fractions of the output. */
  focus?: [number, number];
  /** Retouch the brushes off the notepad before cropping. */
  retouch?: boolean;
}

// The door: 9:16 out of a 3:4 photo, the door centered, the pumpkins on the right step in frame.
const DOOR: Crop = { x: 0.08, y: 0, w: 0.75, h: 1 };
// The letter: the pad's clean middle (after the retouch) lands under the opening text (y 0.42).
const LETTER: Crop = { x: 0.118, y: 0.196, w: 0.65, h: 0.7703 };
const GHOST: Crop = { x: 0.028, y: 0, w: 0.8438, h: 1 };
const HALL: Crop = { x: 0.078, y: 0, w: 0.8438, h: 1 };
const WEB: Crop = { x: 0, y: 0, w: 1, h: 1 };
const SCARE: Crop = { x: 0.179, y: 0.255, w: 0.542, h: 0.4697 };

/**
 * Where the lights sit in the door output, in fractions: [x, y, radius, strength].
 * Measured on the source with a fine grid and mapped through DOOR.
 */
const DOOR_LIGHTS: Array<[number, number, number, number]> = [
  [0.475, 0.055, 0.16, 1], // the lamp over the door
  [0.741, 0.785, 0.13, 1], // the small jack-o'-lantern
  [0.826, 0.865, 0.17, 1], // the big jack-o'-lantern
  [0.187, 0.75, 0.08, 0.8], // the lantern on the left step
  [0.1, 0.845, 0.07, 0.7], // the small lantern below it
  [0.853, 0.76, 0.07, 0.7], // the lantern by the pumpkins
];
/** The door glass, in output fractions: left, top, right, bottom. */
const GLASS = { x0: 0.357, y0: 0.27, x1: 0.633, y1: 0.49 };

const JOBS: Job[] = [
  { out: "door-wish.webp", source: "pexels-3157767.jpg", crop: DOOR, size: [900, 1600], grade: "dusk", focus: [0.5, 0.5] },
  { out: "door-dread.webp", source: "pexels-3157767.jpg", crop: DOOR, size: [900, 1600], grade: "night", focus: [0.5, 0.5] },
  { out: "ghost.webp", source: "pexels-5859658.jpg", crop: GHOST, size: [900, 1600], grade: "porch", focus: [0.47, 0.6] },
  { out: "hall.webp", source: "pexels-9358725.jpg", crop: HALL, size: [900, 1600], grade: "cold", focus: [0.5, 0.42] },
  { out: "letter-wish.webp", source: "pexels-29154434.jpg", crop: LETTER, size: [900, 1600], grade: "autumn", focus: [0.5, 0.5], retouch: true },
  { out: "letter-dread.webp", source: "pexels-29154434.jpg", crop: LETTER, size: [900, 1600], grade: "drained", focus: [0.5, 0.48], retouch: true },
  { out: "web.webp", source: "pexels-19036552.jpg", crop: WEB, size: [1200, 800], grade: "web" },
  { out: "scare.webp", source: "pexels-5422595.jpg", crop: SCARE, size: [1000, 1300], grade: "ember", focus: [0.5, 0.48] },
];

/** A radial vignette as an SVG layer: white at the focus, `edge` at the corners (for multiply). */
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

/** A vertical gradient (for multiply): the sky darker at the top. */
function vertical(w: number, h: number, top: string, mid: string, bottom: string): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${top}"/><stop offset="0.55" stop-color="${mid}"/><stop offset="1" stop-color="${bottom}"/>
      </linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
    </svg>`,
  );
}

/** Warm light pools at the lamps and pumpkins, and the lit door glass (for screen). */
function doorLights(w: number, h: number): Buffer {
  const pools = DOOR_LIGHTS.map(
    ([x, y, r, s], i) =>
      `<radialGradient id="l${i}" cx="${x * w}" cy="${y * h}" r="${r * w}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#ffb347" stop-opacity="${0.85 * s}"/>
        <stop offset="0.4" stop-color="#ff8a1e" stop-opacity="${0.35 * s}"/>
        <stop offset="1" stop-color="#ff7a10" stop-opacity="0"/>
      </radialGradient>`,
  ).join("");
  const circles = DOOR_LIGHTS.map(([x, y, r], i) => `<circle cx="${x * w}" cy="${y * h}" r="${r * w}" fill="url(#l${i})"/>`).join("");
  const gx = GLASS.x0 * w;
  const gy = GLASS.y0 * h;
  const gw = (GLASS.x1 - GLASS.x0) * w;
  const gh = (GLASS.y1 - GLASS.y0) * h;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <defs>${pools}
        <radialGradient id="gl" cx="0.5" cy="0.62" r="0.7">
          <stop offset="0" stop-color="#ffb24f" stop-opacity="0.62"/>
          <stop offset="1" stop-color="#d0701e" stop-opacity="0.3"/>
        </radialGradient>
        <filter id="soft"><feGaussianBlur stdDeviation="3"/></filter>
        <radialGradient id="spill" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color="#ff9a3a" stop-opacity="0.35"/>
          <stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/>
        </radialGradient>
      </defs>
      ${circles}
      <ellipse cx="${gx + gw / 2}" cy="${gy + gh / 2}" rx="${gw * 1.1}" ry="${gh * 0.9}" fill="url(#spill)"/>
      <rect x="${gx + 4}" y="${gy + 6}" width="${gw - 8}" height="${gh - 10}" rx="${gw * 0.12}" fill="url(#gl)" filter="url(#soft)"/>
    </svg>`,
  );
}

/** The door glass blacked out (for multiply), so the Dread twin's window is dead. */
function glassOut(w: number, h: number): Buffer {
  const gx = GLASS.x0 * w;
  const gy = GLASS.y0 * h;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <defs><filter id="soft"><feGaussianBlur stdDeviation="5"/></filter></defs>
      <rect width="100%" height="100%" fill="#fff"/>
      <rect x="${gx + 4}" y="${gy + 6}" width="${(GLASS.x1 - GLASS.x0) * w - 8}" height="${(GLASS.y1 - GLASS.y0) * h - 10}" fill="#3a3a44" filter="url(#soft)"/>
    </svg>`,
  );
}

/** Soft warm light from the upper left, like an open front door behind the camera (for screen). */
function porchLight(w: number, h: number): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <defs><radialGradient id="p" cx="0.42" cy="0.38" r="0.62">
        <stop offset="0" stop-color="#ffb35c" stop-opacity="0.32"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/>
      </radialGradient></defs>
      <rect width="100%" height="100%" fill="url(#p)"/>
    </svg>`,
  );
}

/** A flat color layer (for screen or multiply toning). */
function flat(w: number, h: number, color: string): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${color}"/></svg>`);
}

/** The two brushes on the notepad, in fractions of the source photo (measured with a 5 % grid). */
const BRUSHES: Array<[number, number]> = [
  [0.413, 0.426],
  [0.632, 0.412],
  [0.858, 0.712],
  [0.835, 0.742],
  [0.752, 0.722],
];

/**
 * Paint the brushes off the paper: a median-filtered copy of the photo (small, so the thin brushes vanish,
 * then scaled back and softened) shown only inside a feathered mask around the brushes.
 */
async function retouchBrushes(src: string): Promise<Buffer> {
  const meta = await sharp(src).metadata();
  const W = meta.width ?? 0;
  const H = meta.height ?? 0;
  // At 1/12 scale a brush is about 4 px wide, well under half of the 15 px median window.
  const small = Math.round(W / 12);
  // Two pipelines: sharp applies only the last resize of a chain.
  const tiny = await sharp(src).rotate().resize(small).median(15).blur(1.5).png().toBuffer();
  const clean = await sharp(tiny).resize(W, H, { kernel: "cubic" }).removeAlpha().toBuffer();
  const pts = BRUSHES.map(([x, y]) => `${Math.round(x * W)},${Math.round(y * H)}`).join(" ");
  const mask = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
        <defs><filter id="f"><feGaussianBlur stdDeviation="${Math.round(W / 140)}"/></filter></defs>
        <rect width="100%" height="100%" fill="#000"/>
        <polygon points="${pts}" fill="#fff" filter="url(#f)"/>
      </svg>`,
    ),
  )
    .greyscale()
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const cleanWithAlpha = await sharp(clean).joinChannel(mask, { raw: { width: W, height: H, channels: 1 } }).png().toBuffer();
  return sharp(src).rotate().composite([{ input: cleanWithAlpha }]).jpeg({ quality: 95 }).toBuffer();
}

/** Black, ember red, flame orange and a pale yellow core: the scare's tone curve. */
const EMBER_STOPS: [number, [number, number, number]][] = [
  [0, [0, 0, 0]],
  [0.2, [10, 1, 2]],
  [0.42, [74, 6, 6]],
  [0.62, [160, 30, 12]],
  [0.82, [236, 104, 30]],
  [1, [255, 226, 168]],
];

function emberTone(l: number): [number, number, number] {
  for (let i = 1; i < EMBER_STOPS.length; i++) {
    const [b, cb] = EMBER_STOPS[i];
    const [a, ca] = EMBER_STOPS[i - 1];
    if (l <= b) {
      const t = (l - a) / (b - a);
      return [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t];
    }
  }
  return EMBER_STOPS[EMBER_STOPS.length - 1][1];
}

/**
 * Map each pixel through the ember curve. The jack-o'-lantern's own orange light is kept a step brighter
 * than the gray cobwebs and sheets around it, so the carved face is what burns.
 */
async function toneMapEmber(input: Sharp): Promise<Sharp> {
  const { data, info } = await input.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 3);
  for (let p = 0, q = 0; p < data.length; p += info.channels, q += 3) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const l = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    const warmth = Math.max(0, (r - b) / 255);
    const c = Math.min(1, Math.max(0, (l * (0.76 + warmth * 0.8) - 0.05) / 0.82)) ** 1.1;
    const [tr, tg, tb] = emberTone(c);
    out[q] = tr;
    out[q + 1] = tg;
    out[q + 2] = tb;
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } });
}

/** One grade per look. Wish files share a warm amber grade; Dread files share a cold, drained night. */
async function graded(input: Sharp, grade: Grade, w: number, h: number, focus: [number, number]): Promise<Sharp> {
  const flatten = async (s: Sharp) => sharp(await s.toBuffer());
  switch (grade) {
    case "dusk": {
      // A daylight photo turned to dusk: the white wall goes navy and lilac, the sky end darkest, then the
      // lamps, lanterns, pumpkins and the door glass are lit warm.
      const base = await flatten(
        input
          .modulate({ saturation: 0.78, brightness: 0.78 })
          .recomb([
            [0.84, 0.08, 0.02],
            [0.04, 0.82, 0.08],
            [0.06, 0.12, 0.96],
          ])
          .linear(1.08, -8)
          .composite([
            { input: vertical(w, h, "#3a4170", "#8a8cae", "#8c8290"), blend: "multiply" },
            { input: vignette(w, h, focus, 0.38, "#2a2a44"), blend: "multiply" },
          ]),
      );
      return base.composite([{ input: doorLights(w, h), blend: "screen" }]);
    }
    case "night":
      // The same door at night: colder, darker, nearly colorless, the glass dead, no light anywhere.
      return input
        .modulate({ saturation: 0.3, brightness: 0.6 })
        .recomb([
          [0.74, 0.08, 0.04],
          [0.05, 0.8, 0.1],
          [0.08, 0.16, 1.0],
        ])
        .linear(1.1, -10)
        .composite([
          { input: glassOut(w, h), blend: "multiply" },
          { input: vertical(w, h, "#262a4e", "#74779a", "#5e5e76"), blend: "multiply" },
          { input: vignette(w, h, focus, 0.28, "#08080f"), blend: "multiply" },
        ]);
    case "porch":
      // The trick-or-treater in the porch light: lifted shadows, amber light, a soft vignette.
      return input
        .linear(1.25, 6)
        .recomb([
          [1.08, 0.05, 0],
          [0.02, 0.98, 0],
          [0, 0.04, 0.84],
        ])
        .modulate({ saturation: 0.9 })
        .composite([
          { input: porchLight(w, h), blend: "screen" },
          { input: vignette(w, h, focus, 0.4, "#3a2c28"), blend: "multiply" },
        ]);
    case "cold":
      // The empty corridor: drained, cold blue, the light at the end turned pale and dim.
      return input
        .modulate({ saturation: 0.15, brightness: 0.85 })
        .recomb([
          [0.82, 0.08, 0.04],
          [0.05, 0.86, 0.08],
          [0.06, 0.12, 0.96],
        ])
        .linear(1.12, -6)
        .composite([
          { input: vignette(w, h, focus, 0.22, "#000000"), blend: "multiply" },
          { input: flat(w, h, "#05060e"), blend: "screen" },
        ]);
    case "autumn":
      // Candlelight on the table: a touch of amber, softened saturation, a gentle vignette.
      return input
        .recomb([
          [1.06, 0.04, 0],
          [0.01, 1.0, 0],
          [0, 0.03, 0.86],
        ])
        .modulate({ saturation: 0.92 })
        .linear(1.04, -4)
        .composite([{ input: vignette(w, h, focus, 0.42, "#5a4636"), blend: "multiply" }]);
    case "drained":
      // The same table after midnight: drained and cold, the corners sunk in black, the pad left pale enough
      // to carry the blood text.
      return input
        .modulate({ saturation: 0.22, brightness: 0.72 })
        .recomb([
          [0.66, 0.24, 0.06],
          [0.2, 0.66, 0.1],
          [0.18, 0.3, 0.6],
        ])
        .linear(1.12, -14)
        .composite([
          { input: vignette(w, h, focus, 0.3, "#000000"), blend: "multiply" },
          { input: flat(w, h, "#d8c8c0"), blend: "multiply" },
        ]);
    case "web": {
      // The web as white threads on black, for a screen blend: gray, background crushed to black.
      return input.greyscale().normalise().linear(2.1, -150).modulate({ brightness: 0.95 });
    }
    case "ember": {
      const lit = await flatten(input.composite([{ input: vignette(w, h, focus, 0.26, "#000000"), blend: "multiply" }]));
      const toned = await toneMapEmber(lit);
      return sharp(await toned.png().toBuffer());
    }
  }
}

async function run(job: Job): Promise<void> {
  const src = path.join(SRC, job.source);
  if (!fs.existsSync(src)) throw new Error(`Missing source photo ${src}. Download it from the URL in docs/attributions/halloween.md, then run this script again.`);
  const original = job.retouch ? await retouchBrushes(src) : await sharp(src).rotate().toBuffer();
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
  for (const job of JOBS) await run(job);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
