/**
 * Prepare the landing page example banners (Requirement 40) from real photographs.
 *
 *   npx tsx scripts/prepare-photos-landing.ts
 *
 * Reads the originals from `.local-shots/photo-src/` (ignored by Git; download steps and licenses are in
 * docs/attributions/landing.md), crops or extends each to 2:1 with the props on the right and room for words
 * on the left, and writes a Wish picture and its Dread twin per occasion to `public/photo/landing/`:
 *
 * - Wish: one warm grade for the whole set, so the photos sit next to the painted garden.
 * - Dread: the SAME crop graded to the night palette of the landing hero (`public/mood/scene/garden-dread.webp`):
 *   deep navy, desaturated, vignette, low fog, warm amber glows where there is a light source, and one red
 *   accent (a real moon photo tinted red, or the balloon turned red).
 *
 * The grading runs per pixel on raw buffers, so it is deterministic and needs only sharp. Each file is WebP
 * at quality 78 to 82 and under 350 KB; the script lowers the quality step by step if one is too big.
 */
import fs from "node:fs";
import path from "node:path";
import sharp, { type Sharp } from "sharp";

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

interface WishOpts {
  /** Brightness multiplier before the curve (night photos get a small lift). */
  exposure?: number;
  /** Saturation multiplier, so a loud studio photo and a soft snow photo end up at the same strength. */
  sat?: number;
  /** Strength of the warm highlights and the warm vignette, 0..1.5. */
  warmth: number;
  /** A soft warm light, screen-blended, usually in the corner behind the words. */
  light?: { x: number; y: number; r: number };
}

/**
 * The Wish grade, one palette for the whole banner set so the photos sit next to the painted garden
 * (`public/mood/scene/garden-wish.webp`): warm golden highlights, deeper and slightly warm shadows, a filmic
 * S curve, saturation evened out per photo, and a gentle warm-brown vignette.
 */
function wish(img: Img, opts: WishOpts) {
  const exposure = opts.exposure ?? 1;
  const satK = opts.sat ?? 1;
  for (let i = 0; i < img.length; i += 3) {
    const p = i / 3;
    const x = p % W;
    const y = (p / W) | 0;
    let r = img[i] * exposure;
    let g = img[i + 1] * exposure;
    let b = img[i + 2] * exposure;
    // Saturation, around the pixel's own luminance.
    const l0 = lum(r, g, b);
    r = l0 + (r - l0) * satK;
    g = l0 + (g - l0) * satK;
    b = l0 + (b - l0) * satK;
    // Filmic S curve with the darks pushed a little deeper.
    const curve = (v: number) => {
      const c = clamp(v);
      const s = c + 0.11 * Math.sin(Math.PI * (c - 0.5)) * 0.5;
      return Math.pow(clamp(s), 1.07);
    };
    r = curve(r);
    g = curve(g);
    b = curve(b);
    // Split tone: golden highlights, faintly warm shadows.
    const l = lum(r, g, b);
    const hi = smooth(0.4, 1, l) * opts.warmth;
    const lo = (1 - smooth(0, 0.35, l)) * opts.warmth;
    r += 0.055 * hi + 0.014 * lo;
    g += 0.022 * hi + 0.006 * lo;
    b -= 0.05 * hi + 0.004 * lo;
    // Gentle vignette toward warm brown, centered a little right where the props are.
    const dx = (x / W - 0.58) * 1.5;
    const dy = (y / H - 0.5) * 1.8;
    const d = Math.min(1, dx * dx + dy * dy);
    const vig = 1 - 0.26 * Math.pow(d, 1.3);
    r *= vig;
    g *= vig * (1 - 0.02 * d * opts.warmth);
    b *= vig * (1 - 0.07 * d * opts.warmth);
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
  wish(w, { warmth: 1.1, sat: 1.1, light: { x: 260, y: 120, r: 900 } });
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

/* ---------------------------------------------------------------- Placing a photo on the 2:1 canvas */

type Raw = { data: Buffer; width: number; height: number };

async function raw(pipe: Sharp): Promise<Raw> {
  const { data, info } = await pipe.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Float image from a W x H raw RGB buffer. */
function toImg(r: Raw): Img {
  const img = new Float32Array(W * H * 3);
  for (let i = 0; i < img.length; i++) img[i] = r.data[i] / 255;
  return img;
}

/**
 * Halloween photo: flipped so the lanterns stand on the right, scaled to the full height (1500 x 1000), and the
 * 500 px on the left continued from the photo's own dark edge (its last columns stretched and softened, then
 * sinking further into shadow), so the words sit on a quiet dark porch.
 */
async function halloweenBase(): Promise<Img> {
  // The flipped photo is 1500 x 1000; its right 200 px (most of the red door) fall off the canvas, so the
  // lanterns sit past the middle and the words get 700 px of dark porch.
  const pw = W - 700;
  const ext = 700;
  const full = await sharp(path.join(SRC, "pexels-10210525.jpg")).rotate().flop().resize(1500, H, { fit: "fill", kernel: "lanczos3" }).png().toBuffer();
  const photo = await sharp(full).extract({ left: 0, top: 0, width: pw, height: H }).png().toBuffer();
  const edge = await sharp(photo).extract({ left: 0, top: 0, width: 2, height: H }).resize(ext, H, { fit: "fill" }).blur(8).png().toBuffer();
  const shade = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ext}" height="${H}"><defs><linearGradient id="g" x1="1" y1="0" x2="0" y2="0">
      <stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#4a3e36"/></linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#g)"/></svg>`,
  );
  const left = await sharp(edge).composite([{ input: shade, blend: "multiply" }]).png().toBuffer();
  const canvas = sharp({ create: { width: W, height: H, channels: 3, background: "#000" } }).composite([
    { input: left, left: 0, top: 0 },
    { input: photo, left: ext, top: 0 },
  ]);
  return toImg(await raw(sharp(await canvas.png().toBuffer())));
}

/**
 * Congrats photo: a studio shot of balloons on confetti. Scaled to 1300 px wide at the bottom right; the plain
 * wall above is continued from its top rows, and the 700 px on the left are tiled from the photo's own clean
 * left strip (wall and confetti, mirrored at every seam so the edges meet), leaving open space for the words.
 */
async function congratsBase(): Promise<Img> {
  const pw = 1300;
  const ph = 839;
  const top = H - ph;
  const ext = W - pw;
  const photo = await sharp(path.join(SRC, "pexels-796606.jpg")).rotate().resize(pw, ph, { fit: "fill", kernel: "lanczos3" }).png().toBuffer();
  const sky = await sharp(photo).extract({ left: 0, top: 0, width: pw, height: 6 }).resize(pw, top, { fit: "fill" }).blur(4).png().toBuffer();
  const full = await sharp({ create: { width: pw, height: H, channels: 3, background: "#fff" } })
    .composite([
      { input: sky, left: 0, top: 0 },
      { input: photo, left: 0, top },
    ])
    .png()
    .toBuffer();
  // Each row's bare tone (the wall above, the table below) continues to the left, and the confetti in the
  // photo's clean left strip thins out into it, so the words sit on open space and no pattern repeats.
  const src = await raw(sharp(full));
  const sw = 300;
  const fadeW = 340;
  const rowTone: number[][] = [];
  for (let y = 0; y < H; y++) {
    // The brightest third of the strip is the bare surface, without confetti.
    const vals: number[][] = [];
    for (let x = 0; x < sw; x++) vals.push([0, 1, 2].map((c) => src.data[(y * pw + x) * 3 + c]));
    vals.sort((a, b) => b[0] + b[1] + b[2] - (a[0] + a[1] + a[2]));
    rowTone.push([0, 1, 2].map((c) => vals.slice(0, sw / 3).reduce((s, v) => s + v[c], 0) / (sw / 3)));
  }
  // Smooth the tones down the frame, so no row stands out as a stripe.
  const tone = rowTone.map((_, y) => {
    const out = [0, 0, 0];
    let n = 0;
    for (let k = Math.max(0, y - 24); k <= Math.min(H - 1, y + 24); k++, n++) for (let c = 0; c < 3; c++) out[c] += rowTone[k][c];
    return out.map((v) => v / n);
  });
  const img = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const px = x - ext;
      const keep = px < 0 ? 0 : smooth(0, fadeW, px);
      for (let c = 0; c < 3; c++) {
        const photoV = px < 0 ? tone[y][c] : src.data[(y * pw + px) * 3 + c];
        img[i + c] = (photoV * keep + tone[y][c] * (1 - keep)) / 255;
      }
    }
  return img;
}

/** Darken the image toward the left edge: full brightness from `x1` rightwards, `floor` at x = 0. */
function shadeLeft(img: Img, x1: number, floor: number) {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < x1; x++) {
      const k = floor + (1 - floor) * smooth(0, x1, x);
      const i = (y * W + x) * 3;
      img[i] *= k;
      img[i + 1] *= k;
      img[i + 2] *= k;
    }
}

/* ---------------------------------------------------------------- Halloween: lanterns on a porch at night */

async function halloween() {
  const base = await halloweenBase();
  // Measured on the flipped photo placed at x 500, then moved 200 px right with it: the painted pumpkins and
  // the lantern above them.
  const pumpkins = [
    { x: 1437, y: 562, r: 100 },
    { x: 1191, y: 562, r: 110 },
    { x: 1367, y: 628, r: 80 },
    { x: 1215, y: 674, r: 45 },
    { x: 1203, y: 351, r: 40 },
    { x: 863, y: 543, r: 40 },
  ].map((p) => ({ ...p, x: p.x + 200 }));
  const lantern = { x: 1497, y: 205 };

  // Wish: the same porch, lifted a little and warmed, the lantern glowing gold.
  const w = Float32Array.from(base);
  wish(w, { warmth: 1.1, exposure: 1.12, sat: 1.02 });
  // The light falls off toward the words: the crate on the left sinks into shadow, the lanterns stay lit.
  shadeLeft(w, 1450, 0.25);
  addGlows(w, [
    { x: lantern.x, y: lantern.y + 10, r: 90, color: [1, 0.72, 0.36], strength: 0.4 },
    { x: 1500, y: 520, r: 520, color: [1, 0.62, 0.28], strength: 0.12, squash: 0.7 },
  ]);
  await save(w, "ex-halloween-wish.webp", 0.006);

  // Dread: the porch at deep night, navy and fog, lit only by the lantern; the pumpkins keep a dim amber.
  const d = dread(base, {
    exposure: 0.62,
    gamma: 1.3,
    fog: { strength: 0.34, top: 0.62, bottom: 0.96 },
    sky: 0.3,
    keep: (r, g, b, x, y) => {
      const [h, sat, val] = hsv(r, g, b);
      let near = 0;
      for (const f of pumpkins) near = Math.max(near, 1 - Math.hypot(x - f.x, y - f.y) / (f.r * 1.2));
      if (near <= 0) return null;
      const warm = smooth(0.25, 0.5, sat) * smooth(0.12, 0.35, val) * smooth(8, 16, h) * (1 - smooth(42, 56, h));
      if (warm < 0.02) return null;
      const lit = Math.pow(lum(r, g, b), 1.05);
      return { color: [clamp(lit * 1.3 + 0.04), clamp(lit * 0.6), clamp(lit * 0.16)], amount: clamp(warm * Math.pow(near, 0.6)) };
    },
  });
  addGlows(d, [
    { x: lantern.x, y: lantern.y + 10, r: 70, color: [1, 0.6, 0.2], strength: 0.6 },
    { x: lantern.x, y: lantern.y + 60, r: 300, color: [0.9, 0.42, 0.14], strength: 0.2 },
    ...pumpkins.slice(0, 3).map((f) => ({ x: f.x, y: f.y + f.r * 0.6, r: f.r * 2.2, color: [0.85, 0.36, 0.1] as RGB, strength: 0.1, squash: 0.4 })),
  ]);
  // No moon here: this is a covered porch, and the banner crop would cut a moon on the left in half. The red
  // accent of the set is the moon over the cabin and the balloon at the party.
  await save(d, "ex-halloween-dread.webp", 0.012);
}

/* ---------------------------------------------------------------- Congrats: balloons on confetti */

async function congrats() {
  const base = await congratsBase();
  // Measured on the output (photo at x 700..2000, y 161..1000).
  const pink = { x: 1665, y: 618, r: 330 };
  const yellow = { x: 1198, y: 638, r: 160 };
  const teal = { x: 1533, y: 486, r: 160 };

  // Wish: the studio white turns to warm cream, the balloons stay bright but no louder than the garden.
  const w = Float32Array.from(base);
  wish(w, { warmth: 1.15, sat: 0.86, light: { x: 260, y: 120, r: 900 } });
  await save(w, "ex-congrats-wish.webp");

  // Dread: the party is over. The room goes navy, the balloons fade into the dark, the big one turns blood red.
  const d = dread(base, {
    exposure: 0.42,
    gamma: 1.55,
    fog: { strength: 0.3, top: 0.62, bottom: 0.98 },
    sky: 0.75,
    keep: (r, g, b, x, y) => {
      const [h, sat, val] = hsv(r, g, b);
      // The yellow balloon would glow like a lamp in the night grade: sink it into the navy.
      const inYellow = smooth(0, 0.2, 1 - Math.hypot(x - yellow.x, y - yellow.y) / (yellow.r * 1.1));
      if (inYellow > 0 && h > 35 && h < 75 && sat > 0.25) {
        const l = lum(r, g, b) * 0.2;
        return { color: [l * 0.5, l * 0.62, l * 0.95], amount: clamp(inYellow * smooth(0.2, 0.45, sat)) };
      }
      const inside = smooth(0, 0.15, 1 - Math.hypot(x - pink.x, (y - pink.y) * 1.55) / (pink.r * 1.08));
      if (inside <= 0) return null;
      const dist = Math.min(h, 360 - h);
      const pinkish = smooth(0.2, 0.45, sat) * smooth(0.2, 0.45, val) * (1 - smooth(22, 34, dist));
      if (pinkish < 0.02) return null;
      const l = Math.pow(lum(r, g, b), 1.25);
      const shine = smooth(0.85, 0.98, val) * (1 - smooth(0.15, 0.4, sat)) * 0.45;
      return { color: [clamp(l * 0.95 + shine), clamp(l * 0.07 + shine * 0.6), clamp(l * 0.08 + shine * 0.55)], amount: clamp(pinkish * inside) };
    },
  });
  // A cold light from above on the empty table, and the last amber of the party far behind the words.
  addGlows(d, [{ x: 1500, y: 860, r: 760, color: [0.55, 0.62, 0.8], strength: 0.18, squash: 0.4 }]);
  addGlows(d, [{ x: yellow.x, y: yellow.y, r: yellow.r * 1.4, color: [0.85, 0.5, 0.2], strength: 0.1 }]);
  addGlows(d, [{ x: teal.x, y: teal.y, r: teal.r, color: [0.3, 0.45, 0.6], strength: 0.06 }]);
  await save(d, "ex-congrats-dread.webp", 0.012);
}

async function main() {
  for (const f of ["christmas-cabin.jpg", "pexels-10210525.jpg", "pexels-796606.jpg", "moon-perigee.jpg"]) {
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
