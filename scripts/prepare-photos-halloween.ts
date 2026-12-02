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
 *   ghost.webp        a child in a sheet-ghost costume and witch hat holding a plain jack-o'-lantern pail,
 *                     cut out with a feathered alpha mask, the bottom fading away, graded warm like the lit
 *                     doorway (Wish reward; stands in the doorway, about 0.59:1)
 *   hall-warm.webp    an old house hallway, wooden floor, a glazed door at the end, lamplit amber (seen
 *                     through the opened door in Wish; the doorway's aspect, 0.453:1)
 *   hall.webp         the same hallway at night, graded like door-dread (Dread fake-out, inside the doorway)
 *   letter-wish.webp  a blank notepad among autumn leaves, candles and an old book (the letter, 9:16)
 *   letter-dread.webp the same, drained and cold (the dark letter, 9:16)
 *   web.webp          a dew-covered spider web on black, for a screen blend (3:2)
 *   scare.webp        a carved jack-o'-lantern lit from inside, black and ember red like the Christmas
 *                     Santa scare (Card_Jumpscare, 100:130)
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

type Grade = "dusk" | "night" | "porch" | "lamplit" | "cold" | "autumn" | "drained" | "web" | "ember";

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
  /** Cut the subject out: a polygon in source fractions, feathered, written as the WebP alpha channel. */
  cutout?: { polygon: Array<[number, number]>; feather: number; fadeFrom: number };
}

// The door: 9:16 out of a 3:4 photo, the door centered, the pumpkins on the right step in frame.
const DOOR: Crop = { x: 0.08, y: 0, w: 0.75, h: 1 };
// The letter: the pad's clean middle (after the retouch) lands under the opening text (y 0.42).
const LETTER: Crop = { x: 0.118, y: 0.196, w: 0.65, h: 0.7703 };
// The ghost: the figure from the hat tip down to the knees (the photo ends there), 0.5926:1.
const GHOST: Crop = { x: 0.1, y: 0.1, w: 0.8, h: 0.9 };
/** The ghost's outline (hat, brim, sheet) in source fractions, measured on a 10 % grid. */
const GHOST_OUTLINE: Array<[number, number]> = [
  [0.524, 0.125], // hat tip
  [0.585, 0.305],
  [0.7, 0.333], // brim, right
  [0.752, 0.37],
  [0.77, 0.4],
  [0.745, 0.44],
  [0.684, 0.465],
  [0.668, 0.47], // sheet, right
  [0.67, 0.5],
  [0.695, 0.55],
  [0.72, 0.6],
  [0.765, 0.66],
  [0.79, 0.7],
  [0.815, 0.78],
  [0.82, 0.86],
  [0.81, 1.0],
  [0.21, 1.0], // sheet, left
  [0.15, 0.9],
  [0.145, 0.8],
  [0.17, 0.7],
  [0.2, 0.65],
  [0.23, 0.6],
  [0.236, 0.55],
  [0.26, 0.5],
  [0.3, 0.44],
  [0.292, 0.432], // brim, left
  [0.24, 0.414],
  [0.214, 0.38],
  [0.232, 0.352],
  [0.3, 0.328],
  [0.425, 0.305],
];
// The hallway: the inner door opening of the photo, its dark frame at the edges, to the doorway's 0.453:1.
const HALL: Crop = { x: 0.28, y: 0.14, w: 0.46, h: 0.677 };
const WEB: Crop = { x: 0, y: 0, w: 1, h: 1 };
// The jack-o'-lantern fills the width; the carved face sits right of center (it looks three-quarter left).
// Close on the carved face (it looks three-quarter left), the stem at the top left, so it lunges.
const SCARE: Crop = { x: 0.35, y: 0.37, w: 0.54, h: 0.4683 };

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
  {
    out: "ghost.webp",
    source: "pexels-5590094.jpg",
    crop: GHOST,
    size: [640, 1080],
    grade: "porch",
    focus: [0.5, 0.45],
    cutout: { polygon: GHOST_OUTLINE, feather: 0.01, fadeFrom: 0.8 },
  },
  { out: "hall-warm.webp", source: "pexels-8083980.jpg", crop: HALL, size: [540, 1192], grade: "lamplit", focus: [0.5, 0.4] },
  { out: "hall.webp", source: "pexels-8083980.jpg", crop: HALL, size: [540, 1192], grade: "cold", focus: [0.5, 0.36] },
  { out: "letter-wish.webp", source: "pexels-29154434.jpg", crop: LETTER, size: [900, 1600], grade: "autumn", focus: [0.5, 0.5], retouch: true },
  { out: "letter-dread.webp", source: "pexels-29154434.jpg", crop: LETTER, size: [900, 1600], grade: "drained", focus: [0.5, 0.48], retouch: true },
  { out: "web.webp", source: "pexels-19036552.jpg", crop: WEB, size: [1200, 800], grade: "web" },
  { out: "scare.webp", source: "pexels-29220948.jpg", crop: SCARE, size: [1000, 1300], grade: "ember", focus: [0.55, 0.48] },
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
  [0.18, [12, 1, 2]],
  [0.4, [96, 8, 8]],
  [0.62, [176, 34, 16]],
  [0.84, [240, 112, 36]],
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
 * Map each pixel through the ember curve. Warm pixels (the lit pumpkin skin) get a boost, so the skin reads
 * as deep red like the Christmas Santa scare and the carved face, lit from inside, is what burns.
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
    const c = Math.min(1, Math.max(0, (l * (1.1 + warmth * 0.6) - 0.04) / 0.86)) ** 0.85;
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
      // The trick-or-treater on the step, lit from behind by the open door and from the front by the
      // dusk: the white sheet drops to a warm cream, amber light from above, the front a little darker.
      return input
        .linear(0.86, 4)
        .recomb([
          [1.04, 0.06, 0],
          [0.02, 0.9, 0.02],
          [0, 0.06, 0.68],
        ])
        .modulate({ saturation: 0.92 })
        .composite([
          { input: porchLight(w, h), blend: "screen" },
          { input: vertical(w, h, "#fff4e4", "#e9d2bc", "#9a7c70"), blend: "multiply" },
          { input: vignette(w, h, focus, 0.5, "#7a5e50"), blend: "multiply" },
        ]);
    case "lamplit":
      // The hallway seen past the opening door in Wish: lamplight, the window glow turned amber, deep
      // brown shadows in the frame.
      return input
        .modulate({ saturation: 0.7, brightness: 0.92 })
        .recomb([
          [1.08, 0.1, 0],
          [0.04, 0.86, 0.02],
          [0, 0.06, 0.52],
        ])
        .linear(1.02, -4)
        .composite([
          { input: vignette(w, h, focus, 0.36, "#4a2a1a"), blend: "multiply" },
          { input: flat(w, h, "#2a1206"), blend: "screen" },
        ]);
    case "cold":
      // The same hallway at night, graded like door-dread: nearly colorless, navy, the window at the end a
      // faint cold gray, the near floor sunk in black.
      return input
        .modulate({ saturation: 0.3, brightness: 0.78 })
        .recomb([
          [0.74, 0.08, 0.04],
          [0.05, 0.8, 0.1],
          [0.08, 0.16, 1.0],
        ])
        .linear(1.1, -8)
        .composite([
          { input: vertical(w, h, "#8a8eb4", "#7c80a6", "#2a2a40"), blend: "multiply" },
          { input: vignette(w, h, focus, 0.3, "#0a0a14"), blend: "multiply" },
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
      const lit = await flatten(input.composite([{ input: vignette(w, h, focus, 0.42, "#000000"), blend: "multiply" }]));
      const toned = await toneMapEmber(lit);
      return sharp(await toned.png().toBuffer());
    }
  }
}

/**
 * Cut the subject out of its background: the outline (source fractions, mapped through the crop) filled
 * white, blurred into a soft edge, and faded out toward the bottom, then joined as the alpha channel.
 */
async function cutOut(img: Sharp, cut: NonNullable<Job["cutout"]>, crop: Crop, w: number, h: number): Promise<Sharp> {
  const pts = cut.polygon.map(([x, y]) => `${(((x - crop.x) / crop.w) * w).toFixed(1)},${(((y - crop.y) / crop.h) * h).toFixed(1)}`).join(" ");
  const alpha = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
        <defs>
          <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="${cut.fadeFrom}" stop-color="#fff"/><stop offset="1" stop-color="#000"/>
          </linearGradient>
          <filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${(cut.feather * w).toFixed(1)}"/></filter>
        </defs>
        <rect width="100%" height="100%" fill="#000"/>
        <polygon points="${pts}" fill="url(#fade)" filter="url(#soft)"/>
      </svg>`,
    ),
  )
    .greyscale()
    // Pull the soft edge inward, so no background halo survives the feather.
    .linear(1.5, -0.4 * 255)
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const rgb = await img.removeAlpha().png().toBuffer();
  return sharp(rgb).joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } });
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
  let img = await graded(sharp(cropped), job.grade, w, h, job.focus ?? [0.5, 0.5]);
  if (job.cutout) img = await cutOut(img, job.cutout, job.crop, w, h);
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
  // PHOTO_ONLY=ghost,hall rebuilds only the files whose names contain one of the words.
  const only = process.env.PHOTO_ONLY?.split(",").filter(Boolean);
  for (const job of JOBS) if (!only || only.some((o) => job.out.includes(o))) await run(job);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
