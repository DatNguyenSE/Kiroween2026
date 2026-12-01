/**
 * Prepare the landing page example banners (Requirement 40) from real photographs.
 *
 *   npx tsx scripts/prepare-photos-landing.ts
 *
 * Reads the originals from `.local-shots/photo-src/` (ignored by Git; download steps and licenses are in
 * docs/attributions/landing.md), crops each to 2:1 with the props on the right and room for words on the
 * left, and writes a Wish picture and its Dread twin per occasion to `public/photo/landing/`:
 *
 * - Wish: the photo with a light, warm grade.
 * - Dread: the SAME crop graded to the night palette of the landing hero (`public/mood/scene/garden-dread.webp`):
 *   deep navy, desaturated, vignette, low fog, warm amber glows where there is a light source, and one red
 *   accent (a real moon photo tinted red, or the balloon turned red).
 *
 * The grading runs per pixel on raw buffers, so it is deterministic and needs only sharp. Each file is WebP
 * at quality 78 to 82 and under 350 KB; the script lowers the quality step by step if one is too big.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = ".local-shots/photo-src";
const OUT = "public/photo/landing";
const W = 2000;
const H = 1000;
const MAX_BYTES = 350 * 1024;

type RGB = [number, number, number];
/** A light source added with a screen blend: center and radius in output pixels. */
interface Glow {
  x: number;
  y: number;
  r: number;
  color: RGB;
  strength: number;
  /** Ellipse: vertical radius = r * squash. */
  squash?: number;
}
interface Crop {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Image as floats in 0..1, three channels, W x H. */
type Img = Float32Array;

/** `soften` is a small blur sigma for very detailed sources (straw, gravel) that would not fit in 350 KB. */
async function load(file: string, crop: Crop, soften = 0): Promise<Img> {
  let pipe = sharp(path.join(SRC, file)).rotate().extract(crop).resize(W, H, { fit: "fill", kernel: "lanczos3" });
  if (soften > 0) pipe = sharp(await pipe.png().toBuffer()).blur(soften);
  const { data } = await pipe
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const img = new Float32Array(W * H * 3);
  for (let i = 0; i < img.length; i++) img[i] = data[i] / 255;
  return img;
}

async function save(img: Img, name: string, grain = 0) {
  const buf = Buffer.alloc(W * H * 3);
  // Night pictures get a little grain, like film, so the dark gradients never band.
  let seed = 1234567;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) - 0.5;
  for (let i = 0; i < img.length; i += 3) {
    const n = rand() * grain;
    for (let c = 0; c < 3; c++) buf[i + c] = Math.max(0, Math.min(255, Math.round((img[i + c] + n) * 255)));
  }
  const file = path.join(OUT, name);
  for (let q = 82; q >= 78; q -= 2) {
    const out = await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: q, effort: 6 }).toBuffer();
    if (out.length <= MAX_BYTES || q === 78) {
      fs.writeFileSync(file, out);
      console.log(`${file}  ${W}x${H}  q${q}  ${(out.length / 1024).toFixed(0)} KB`);
      if (out.length > MAX_BYTES) throw new Error(`${file} is over 350 KB even at quality 78. Raise its soften value.`);
      return;
    }
  }
}

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

/** Smooth value noise, a few octaves, stretched sideways: the shape of drifting ground fog. */
function fogField(seed: number): Float32Array {
  const hash = (x: number, y: number) => {
    let h = x * 374761393 + y * 668265263 + seed * 2147483647;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi);
    const b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1);
    const d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const f = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let v = 0;
      let amp = 0.55;
      let fx = x / 420;
      let fy = y / 110;
      for (let o = 0; o < 4; o++) {
        v += amp * noise(fx, fy);
        fx *= 2.1;
        fy *= 2.1;
        amp *= 0.5;
      }
      f[y * W + x] = v;
    }
  return f;
}

/** Screen-blend a soft light onto the image. */
function addGlows(img: Img, glows: Glow[]) {
  for (const g of glows) {
    const ry = g.r * (g.squash ?? 1);
    const x0 = Math.max(0, Math.floor(g.x - g.r));
    const x1 = Math.min(W - 1, Math.ceil(g.x + g.r));
    const y0 = Math.max(0, Math.floor(g.y - ry));
    const y1 = Math.min(H - 1, Math.ceil(g.y + ry));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot((x - g.x) / g.r, (y - g.y) / ry);
        if (d >= 1) continue;
        const k = Math.pow(1 - d, 2.2) * g.strength;
        const i = (y * W + x) * 3;
        for (let c = 0; c < 3; c++) img[i + c] = 1 - (1 - img[i + c]) * (1 - g.color[c] * k);
      }
  }
}

/** The light Wish grade: a touch warmer, a touch more contrast, a soft warm light in one corner. */
function wish(img: Img, opts: { warmth: number; light?: { x: number; y: number; r: number } }) {
  for (let i = 0; i < img.length; i += 3) {
    const p = i / 3;
    const x = p % W;
    const y = (p / W) | 0;
    let r = img[i];
    let g = img[i + 1];
    let b = img[i + 2];
    // Gentle S curve.
    r = r + 0.08 * Math.sin(Math.PI * (r - 0.5)) * 0.5;
    g = g + 0.08 * Math.sin(Math.PI * (g - 0.5)) * 0.5;
    b = b + 0.08 * Math.sin(Math.PI * (b - 0.5)) * 0.5;
    r *= 1 + 0.06 * opts.warmth;
    g *= 1 + 0.02 * opts.warmth;
    b *= 1 - 0.06 * opts.warmth;
    if (opts.light) {
      const d = Math.hypot(x - opts.light.x, y - opts.light.y) / opts.light.r;
      const k = Math.max(0, 1 - d) ** 2 * 0.35;
      r = 1 - (1 - r) * (1 - k * 1.0);
      g = 1 - (1 - g) * (1 - k * 0.86);
      b = 1 - (1 - b) * (1 - k * 0.62);
    }
    img[i] = clamp(r);
    img[i + 1] = clamp(g);
    img[i + 2] = clamp(b);
  }
}

interface DreadOpts {
  /** How dark the night is: multiplies the remapped brightness. */
  exposure: number;
  /** Brightness curve; above 1 crushes the darks further. */
  gamma: number;
  /** Fog: strength and the band it lives in (fractions of the height). */
  fog: { strength: number; top: number; bottom: number };
  /** Optional per-pixel hook that can keep or relight warm pixels (pumpkins, the balloon). */
  keep?: (r: number, g: number, b: number, x: number, y: number) => { color: RGB; amount: number } | null;
  /** Darken the top of the frame toward the night sky. */
  sky?: number;
}

const NAVY: RGB = [0.5, 0.64, 1.0];
const FOG: RGB = [0.58, 0.64, 0.74];

function dread(src: Img, opts: DreadOpts): Img {
  const img = new Float32Array(src.length);
  const fog = fogField(7);
  for (let i = 0; i < src.length; i += 3) {
    const p = i / 3;
    const x = p % W;
    const y = (p / W) | 0;
    const r0 = src[i];
    const g0 = src[i + 1];
    const b0 = src[i + 2];
    const l = lum(r0, g0, b0);
    // Moonlight: almost no color, blue tint, darks pushed down.
    const v = Math.pow(l, opts.gamma) * opts.exposure;
    let r = v * NAVY[0] * 0.88 + r0 * v * 0.12;
    let g = v * NAVY[1] * 0.88 + g0 * v * 0.12;
    let b = v * NAVY[2] * 0.88 + b0 * v * 0.12;
    // Night sky: the top fades toward deep navy.
    if (opts.sky) {
      const k = (1 - smooth(0, 0.55, y / H)) * opts.sky;
      r = r * (1 - k) + 0.03 * k;
      g = g * (1 - k) + 0.045 * k;
      b = b * (1 - k) + 0.09 * k;
    }
    // Vignette.
    const dx = (x / W - 0.55) * 1.6;
    const dy = (y / H - 0.5) * 1.9;
    const vig = 1 - 0.55 * Math.min(1, Math.pow(dx * dx + dy * dy, 1.15));
    r *= vig;
    g *= vig;
    b *= vig;
    // Kept or relit warm pixels.
    const kept = opts.keep?.(r0, g0, b0, x, y);
    if (kept && kept.amount > 0) {
      r = r * (1 - kept.amount) + kept.color[0] * kept.amount;
      g = g * (1 - kept.amount) + kept.color[1] * kept.amount;
      b = b * (1 - kept.amount) + kept.color[2] * kept.amount;
    }
    // Low fog, thickest near the ground band, broken up by the noise.
    const band = smooth(opts.fog.top, opts.fog.bottom, y / H) * (1 - smooth(0.97, 1.2, y / H));
    const f = clamp((fog[p] - 0.35) * 1.8) * band * opts.fog.strength;
    r = r + (FOG[0] - r) * f;
    g = g + (FOG[1] - g) * f;
    b = b + (FOG[2] - b) * f;
    img[i] = clamp(r);
    img[i + 1] = clamp(g);
    img[i + 2] = clamp(b);
  }
  return img;
}

/** Composite the real moon photo (black background) tinted blood red, with a soft halo, by screen blend. */
async function addMoon(img: Img, cx: number, cy: number, radius: number) {
  const size = Math.round(radius * 2 * 1.04);
  const { data } = await sharp(path.join(SRC, "moon-perigee.jpg"))
    .resize(size, size)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const tint: RGB = [1.0, 0.24, 0.18];
  const x0 = Math.round(cx - size / 2);
  const y0 = Math.round(cy - size / 2);
  // Halo first.
  addGlows(img, [
    { x: cx, y: cy, r: radius * 2.6, color: [0.75, 0.12, 0.1], strength: 0.42 },
    { x: cx, y: cy, r: radius * 1.35, color: [0.9, 0.2, 0.14], strength: 0.5 },
  ]);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const X = x0 + x;
      const Y = y0 + y;
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const s = (y * size + x) * 3;
      const l = lum(data[s] / 255, data[s + 1] / 255, data[s + 2] / 255);
      const m = Math.pow(l, 0.9) * 1.05;
      const i = (Y * W + X) * 3;
      for (let c = 0; c < 3; c++) img[i + c] = 1 - (1 - img[i + c]) * (1 - clamp(m * tint[c]));
    }
}

/* ---------------------------------------------------------------- Christmas: a log cabin in deep snow */

async function christmas() {
  // 3648 x 2736 original. A 2:1 band with the cabin right of center and open snow and sky on the left.
  const crop = { left: 0, top: 560, width: 3648, height: 1824 };
  const base = await load("christmas-cabin.jpg", crop);
  // Output coordinates of the three front windows and the small side window (measured on the output).
  const sx = W / crop.width;
  const at = (X: number, Y: number) => ({ x: X * sx, y: (Y - crop.top) * sx });
  // Source coordinates measured on the original (3648 wide).
  const windows = [at(2105, 1801), at(2295, 1801), at(2533, 1801), at(2831, 1795)];
  const eaveY = at(0, 1735).y;

  // Wish: soft daylight, a warm light low in the sky top-left, the windows lit from inside, fairy lights on the eave.
  const w = Float32Array.from(base);
  wish(w, { warmth: 1, light: { x: 260, y: 120, r: 900 } });
  addGlows(
    w,
    windows.flatMap((p, i) => [
      { x: p.x, y: p.y, r: i === 3 ? 26 : 40, color: [1, 0.72, 0.32] as RGB, strength: 0.75, squash: 1.2 },
      { x: p.x, y: p.y, r: i === 3 ? 60 : 90, color: [1, 0.66, 0.3] as RGB, strength: 0.3 },
    ]),
  );
  addGlows(w, fairyLights(at(1960, 0).x, at(2740, 0).x, eaveY, 0.9));
  await save(w, "ex-christmas-wish.webp");

  // Dread: the same cabin at night. Snow goes blue-grey, a red moon rises over the field, the windows glow amber.
  const d = dread(base, { exposure: 0.5, gamma: 1.45, fog: { strength: 0.42, top: 0.5, bottom: 0.86 }, sky: 0.82 });
  addGlows(
    d,
    windows.flatMap((p, i) => [
      { x: p.x, y: p.y, r: i === 3 ? 22 : 34, color: [1, 0.62, 0.22] as RGB, strength: i === 1 ? 0.95 : 0.7, squash: 1.2 },
      { x: p.x, y: p.y, r: i === 3 ? 70 : 120, color: [0.95, 0.5, 0.18] as RGB, strength: 0.28 },
    ]),
  );
  // The snow in front of the windows catches their light.
  addGlows(d, [{ x: windows[1].x, y: windows[1].y + 150, r: 280, color: [0.9, 0.5, 0.2], strength: 0.12, squash: 0.35 }]);
  await addMoon(d, 250, 170, 92);
  await save(d, "ex-christmas-dread.webp", 0.012);
}

/** Small warm bulbs along a line, like a string of fairy lights. */
function fairyLights(x0: number, x1: number, y: number, strength: number): Glow[] {
  const out: Glow[] = [];
  const n = 16;
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n;
    const sag = Math.sin((k / n) * Math.PI * 4) * 3;
    const warm: RGB = k % 3 === 0 ? [1, 0.55, 0.35] : k % 3 === 1 ? [1, 0.82, 0.45] : [1, 0.7, 0.4];
    out.push({ x, y: y + 6 + sag, r: 9, color: warm, strength });
    out.push({ x, y: y + 6 + sag, r: 3, color: [1, 1, 0.9], strength: 0.9 });
  }
  return out;
}

/* ---------------------------------------------------------------- Halloween: jack-o'-lanterns on a doorstep */

async function halloween() {
  // 3840 x 1774 original. A centered 2:1 crop keeps every lantern.
  const crop = { left: 146, top: 0, width: 3548, height: 1774 };
  const base = await load("halloween-bergem.jpg", crop, 0.9);
  const s = W / crop.width;
  const at = (X: number, Y: number) => ({ x: (X - crop.left) * s, y: Y * s });
  // Lantern faces, measured on the original.
  const faces = [
    { ...at(350, 1080), r: 210 },
    { ...at(1740, 300), r: 170 },
    { ...at(2010, 420), r: 210 },
    { ...at(2490, 340), r: 190 },
    { ...at(2480, 1440), r: 260 },
    { ...at(3120, 1160), r: 220 },
  ];

  const w = Float32Array.from(base);
  wish(w, { warmth: 0.6, light: { x: 200, y: 80, r: 1000 } });
  await save(w, "ex-halloween-wish.webp");

  // Dread: the doorstep after dark, lit only by the lanterns.
  const d = dread(base, {
    exposure: 0.34,
    gamma: 1.5,
    fog: { strength: 0.38, top: 0.62, bottom: 0.95 },
    sky: 0.4,
    keep: (r, g, b, x, y) => {
      const [h, sat, val] = hsv(r, g, b);
      // Distance to the nearest lantern: the pumpkin keeps its color near a candle and fades away from it.
      let near = 0;
      for (const f of faces) near = Math.max(near, 1 - Math.hypot(x - f.x, y - f.y) / (f.r * 1.15));
      if (near <= 0) return null;
      // One soft mask for the whole pumpkin, rind and carved flesh alike (wide, smooth thresholds, so JPEG
      // noise never breaks it into patches), and the color always follows the photo's own brightness, so
      // every ridge and cut keeps its shading.
      const warm = smooth(0.12, 0.42, sat) * smooth(0.18, 0.45, val) * smooth(2, 10, h) * (1 - smooth(44, 60, h));
      if (warm < 0.02) return null;
      const l = lum(r, g, b);
      // Pale carved flesh reads as candle-lit from inside; deep orange rind stays darker.
      const lit = Math.pow(l, 1.1);
      return { color: [clamp(lit * 0.95 + 0.04), clamp(lit * 0.52), clamp(lit * 0.16)], amount: clamp(warm * Math.pow(near, 0.8) * 0.9) };
    },
  });
  // Candle light inside each lantern, spilling onto the brick and the paving.
  addGlows(
    d,
    faces.flatMap((f) => [
      { x: f.x, y: f.y, r: f.r * 0.55, color: [1, 0.62, 0.2] as RGB, strength: 0.55 },
      { x: f.x, y: f.y + f.r * 0.2, r: f.r * 1.9, color: [0.85, 0.38, 0.12] as RGB, strength: 0.22 },
    ]),
  );
  await save(d, "ex-halloween-dread.webp", 0.012);
}

/* ---------------------------------------------------------------- Congrats: party poppers by a balloon */

async function congrats() {
  // 3264 x 2448 original. The table, the four poppers and the balloon, with the white cloth on the left.
  const crop = { left: 272, top: 952, width: 2992, height: 1496 };
  const base = await load("congrats-poppers.jpg", crop);
  const s = W / crop.width;
  const at = (X: number, Y: number) => ({ x: (X - crop.left) * s, y: (Y - crop.top) * s });
  const balloon = { ...at(2715, 1060), r: 430 * s };

  const w = Float32Array.from(base);
  wish(w, { warmth: 0.8, light: { x: 240, y: 100, r: 900 } });
  await save(w, "ex-congrats-wish.webp");

  // Dread: the party is over. The room goes dark, one cold light on the table, and the balloon turns blood red.
  const d = dread(base, {
    exposure: 0.5,
    gamma: 1.6,
    fog: { strength: 0.26, top: 0.6, bottom: 0.98 },
    sky: 0.6,
    keep: (r, g, b, x, y) => {
      const [h, sat, val] = hsv(r, g, b);
      // A soft edge around the balloon, so its outline never cuts hard into the night.
      const inBalloon = smooth(0, 0.12, 1 - Math.hypot(x - balloon.x, (y - balloon.y) * 1.05) / (balloon.r * 1.1));
      if (inBalloon <= 0) return null;
      const orange = smooth(0.25, 0.55, sat) * smooth(0.15, 0.4, val) * smooth(4, 12, h) * (1 - smooth(44, 58, h));
      if (orange < 0.02) return null;
      // Blood red that follows the rubber's own light: dark at the rim, a glossy highlight where the room light hit it.
      const l = Math.pow(lum(r, g, b), 1.35);
      const shine = smooth(0.82, 0.98, val) * (1 - smooth(0.2, 0.5, sat)) * 0.5;
      return { color: [clamp(l * 0.78 + shine), clamp(l * 0.06 + shine * 0.7), clamp(l * 0.07 + shine * 0.65)], amount: clamp(orange * inBalloon) };
    },
  });
  // One cold light over the table, and the last warm glow of the party far behind it.
  addGlows(d, [{ x: at(1700, 1950).x, y: at(1700, 1950).y, r: 760, color: [0.55, 0.62, 0.8], strength: 0.22, squash: 0.45 }]);
  addGlows(d, [{ x: 330, y: 110, r: 380, color: [0.95, 0.55, 0.22], strength: 0.12, squash: 0.5 }]);
  await save(d, "ex-congrats-dread.webp", 0.012);
}

async function main() {
  for (const f of ["christmas-cabin.jpg", "halloween-bergem.jpg", "congrats-poppers.jpg", "moon-perigee.jpg"]) {
    if (!fs.existsSync(path.join(SRC, f)))
      throw new Error(`Missing ${path.join(SRC, f)}. Download the originals listed in docs/attributions/landing.md first.`);
  }
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv[2];
  if (!only || only === "christmas") await christmas();
  if (!only || only === "halloween") await halloween();
  if (!only || only === "congrats") await congrats();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
