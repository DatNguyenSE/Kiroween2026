/**
 * Prepare the envelope photographs (one envelope for every occasion, docs/HANDOFF.md open task 1, and
 * rituals-contract.md "Image policy"). Real photos from Pexels (Pexels License), recorded in
 * docs/attributions/envelope.md.
 *
 *   npx tsx scripts/prepare-photos-envelope.ts
 *
 * Reads the full-size originals from PHOTO_SOURCE_DIR (default `.local-shots/photo-src/envelope`, ignored by
 * Git) and writes WebP files to public/photo/envelope:
 *
 *   body.webp    the back of the envelope: a real sheet of aged paper with torn (deckled) edges, graded to
 *                warm candlelit cream, burnt slightly at the torn rim, with the two soft side folds pressed in
 *   flap.webp    the top flap: the same sheet mirrored (so its grain differs), cut to a triangle whose two
 *                lower edges are torn by hand (seeded noise) with the pale fibers a real tear shows
 *   fir.webp     Christmas: an evergreen twig cut out of a white background, deep winter green
 *   oak.webp     Halloween: a dried oak leaf cut out of a black background (its deep-shadow lobes keyed out
 *                with the black), warm brown, the blue cast removed
 *   ribbon.webp  Congrats: a thin satin ribbon cut out of white marble, deepened to old gold
 *
 * The wax seal, the light, the grain, the cast shadow and the handwriting are drawn in code
 * (components/decor.tsx WaxSeal, components/player/envelope.css).
 */
import fs from "node:fs";
import path from "node:path";
import sharp, { type Sharp } from "sharp";

const SRC = process.env.PHOTO_SOURCE_DIR ?? path.join(".local-shots", "photo-src", "envelope");
const OUT = path.join("public", "photo", "envelope");
const MAX_BYTES = 350 * 1024;
const QUALITY = 80;

const PAPER = "paper-38316250.jpg"; // a PNG with alpha despite the name (Pexels serves the original file)
const FIR = "fir-6102552.jpg";
const OAK = "oak-5644742.jpg";
const RIBBON = "ribbon-5485122.jpg";

/** Envelope size in px (4:3); shown at most 460 CSS px wide, so this covers 2x screens. */
const W = 1000;
const H = 750;
/** The flap tip, as a fraction of the envelope height. Must match `--tip` in envelope.css. */
const TIP = 0.54;

interface Raw {
  data: Buffer;
  w: number;
  h: number;
}

const clamp = (v: number, lo = 0, hi = 255) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (v: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Deterministic noise so every run writes the same pictures. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function rgba(input: Sharp): Promise<Raw> {
  // 8 bits per channel even when the source is a 16-bit PNG.
  const { data, info } = await input.toColourspace("srgb").ensureAlpha().raw({ depth: "uchar" }).toBuffer({ resolveWithObject: true });
  if (info.channels !== 4) throw new Error(`expected 4 channels, got ${info.channels}`);
  return { data, w: info.width, h: info.height };
}

/** A one-channel raw result, whatever channel count sharp chose for the output. */
async function grey(img: Sharp, w: number, h: number): Promise<Buffer> {
  const { data, info } = await img.raw({ depth: "uchar" }).toBuffer({ resolveWithObject: true });
  if (info.channels === 1) return data;
  const one = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) one[i] = data[i * info.channels];
  return one;
}

function fromRaw(r: Raw): Sharp {
  return sharp(r.data, { raw: { width: r.w, height: r.h, channels: 4 } });
}

/** One channel of `r` as a grey raw buffer, blurred by sigma. */
async function blurredChannel(r: Raw, ch: number, sigma: number): Promise<Buffer> {
  const one = Buffer.alloc(r.w * r.h);
  for (let i = 0; i < r.w * r.h; i++) one[i] = r.data[i * 4 + ch];
  return grey(sharp(one, { raw: { width: r.w, height: r.h, channels: 1 } }).blur(sigma), r.w, r.h);
}

function alphaBox(r: Raw, min = 40) {
  let x0 = r.w,
    y0 = r.h,
    x1 = 0,
    y1 = 0;
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++)
      if (r.data[(y * r.w + x) * 4 + 3] > min) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/**
 * Aged cream under one warm candle: the yellow pulled down to old ivory, a little more contrast so the fibers
 * read, and the torn rim burnt a shade darker and browner (real old paper darkens from the edge in).
 */
async function gradePaper(r: Raw, lift = 1): Promise<Raw> {
  const edge = await blurredChannel(r, 3, 14);
  const out = Buffer.from(r.data);
  for (let i = 0; i < r.w * r.h; i++) {
    const o = i * 4;
    const R = r.data[o],
      G = r.data[o + 1],
      B = r.data[o + 2];
    const L = 0.3 * R + 0.59 * G + 0.11 * B;
    // Contrast around the paper's mid tone, then tint toward ivory (keeps the photo's texture in L).
    const l = clamp((L - 150) * 1.25 + 168) * lift;
    let nr = 0.55 * R + 0.45 * l * 1.04;
    let ng = 0.55 * G + 0.45 * l * 0.95;
    let nb = 0.55 * B + 0.45 * l * 0.8;
    // Edge burn: inside the sheet, near the tear.
    const e = 1 - edge[i] / 255;
    const burn = smooth(e, 0.02, 0.5) * 0.55;
    nr = nr * (1 - burn) + 96 * burn;
    ng = ng * (1 - burn) + 58 * burn;
    nb = nb * (1 - burn) + 30 * burn;
    out[o] = clamp(nr);
    out[o + 1] = clamp(ng);
    out[o + 2] = clamp(nb);
  }
  return { data: out, w: r.w, h: r.h };
}

/** A torn line from a to b: many small steps with layered noise, plus a few fiber spikes. */
function tornEdge(ax: number, ay: number, bx: number, by: number, seed: number, amp: number): Array<[number, number]> {
  const rand = rng(seed);
  const n = 220;
  const len = Math.hypot(bx - ax, by - ay);
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  const pts: Array<[number, number]> = [];
  let slow = 0,
    mid = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    slow += (rand() - 0.5) * 0.9;
    slow *= 0.92;
    mid += (rand() - 0.5) * 1.6;
    mid *= 0.6;
    const spike = rand() < 0.04 ? (rand() - 0.3) * 2.2 : 0;
    const taper = Math.min(1, t * 12, (1 - t) * 12);
    const off = (slow * 1.4 + mid + spike) * amp * taper;
    pts.push([ax + (bx - ax) * t + nx * off, ay + (by - ay) * t + ny * off]);
  }
  return pts;
}

async function polygonMask(w: number, h: number, pts: Array<[number, number]>, blur: number): Promise<Buffer> {
  const p = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#000"/><polygon points="${p}" fill="#fff"/></svg>`;
  return grey(sharp(Buffer.from(svg)).greyscale().blur(blur), w, h);
}

async function save(img: Sharp, name: string, opts: { alphaQuality?: number } = {}) {
  const file = path.join(OUT, name);
  const buf = await img.webp({ quality: QUALITY, alphaQuality: opts.alphaQuality ?? 90, effort: 6, smartSubsample: true }).toBuffer();
  if (buf.length > MAX_BYTES) throw new Error(`${name} is ${Math.round(buf.length / 1024)} KB, over 350 KB`);
  fs.writeFileSync(file, buf);
  const m = await sharp(buf).metadata();
  console.log(`${name.padEnd(12)} ${m.width}x${m.height} ${Math.round(buf.length / 1024)} KB`);
  return buf.length;
}

async function envelope(): Promise<number> {
  const src = sharp(path.join(SRC, PAPER));
  const full = await rgba(src);
  const box = alphaBox(full);
  // The sheet, stretched a little to 4:3 (paper grain does not mind 8 percent).
  const sheet = await rgba(sharp(path.join(SRC, PAPER)).extract(box).resize(W, H, { fit: "fill" }));
  const body = await gradePaper(sheet);

  // Two side folds from the bottom corners toward the middle, pressed into the paper: a soft dark line with a
  // pale line under it, and the bottom panel a touch lighter (it sits on top of the side panels).
  const fold = (x0: number, y0: number, x1: number, y1: number) => `M${x0} ${y0} Q ${(x0 + x1) / 2 + (x1 > x0 ? 10 : -10)} ${(y0 + y1) / 2 + 6} ${x1} ${y1}`;
  const folds = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><filter id="b"><feGaussianBlur stdDeviation="1.6"/></filter><filter id="s"><feGaussianBlur stdDeviation="7"/></filter></defs>
    <path d="M30 ${H - 18} L ${W / 2} ${H * 0.6} L ${W - 30} ${H - 18} L ${W - 30} ${H} L 30 ${H} Z" fill="#fff" opacity="0.05" filter="url(#s)"/>
    <g fill="none" stroke-linecap="round" filter="url(#b)">
      <path d="${fold(28, H - 16, W / 2 - 6, H * 0.6)}" stroke="#4a2c12" stroke-width="3" opacity="0.32"/>
      <path d="${fold(W - 28, H - 16, W / 2 + 6, H * 0.6)}" stroke="#4a2c12" stroke-width="3" opacity="0.32"/>
      <path d="${fold(30, H - 12, W / 2 - 6, H * 0.6 + 4)}" stroke="#fff4dc" stroke-width="2" opacity="0.28"/>
      <path d="${fold(W - 30, H - 12, W / 2 + 6, H * 0.6 + 4)}" stroke="#fff4dc" stroke-width="2" opacity="0.28"/>
    </g></svg>`;
  const bodyRgb = await sharp(await fromRaw(body).removeAlpha().png().toBuffer())
    .composite([{ input: Buffer.from(folds) }])
    .removeAlpha()
    .raw({ depth: "uchar" })
    .toBuffer();
  const bodyAlpha = Buffer.alloc(W * H);
  for (let i = 0; i < W * H; i++) bodyAlpha[i] = body.data[i * 4 + 3];
  let total = await save(sharp(bodyRgb, { raw: { width: W, height: H, channels: 3 } }).joinChannel(bodyAlpha, { raw: { width: W, height: H, channels: 1 } }), "body.webp");

  // The flap: the same sheet mirrored, a shade lighter (it is raised toward the candle), cut to a triangle with
  // two hand-torn lower edges. Its top edge is the sheet's own torn top edge.
  const mirrored = await rgba(fromRaw(sheet).flop());
  const flapPaper = await gradePaper(mirrored, 1.05);
  const tipY = H * TIP;
  const left = tornEdge(W / 2, tipY, -4, 6, 7, 3.2).reverse();
  const right = tornEdge(W / 2, tipY, W + 4, 6, 11, 3.2);
  // Round the tip a little, as a real folded flap is.
  const tipRound: Array<[number, number]> = [
    [W / 2 - 10, tipY - 5],
    [W / 2, tipY + 1],
    [W / 2 + 10, tipY - 5],
  ];
  const tri = [[-20, -20] as [number, number], ...left.slice(0, -3), ...tipRound, ...right.slice(3), [W + 20, -20] as [number, number]];
  const triMask = await polygonMask(W, H, tri, 0.9);
  const triSoft = await grey(sharp(triMask, { raw: { width: W, height: H, channels: 1 } }).blur(2.4), W, H);
  const fh = Math.ceil(tipY + 14);
  const flap = Buffer.alloc(W * fh * 4);
  for (let y = 0; y < fh; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const o = i * 4;
      const m = triMask[i] / 255;
      // Torn paper shows pale fibers right at the tear: lighten a thin band inside the cut.
      const rim = m * smooth(1 - triSoft[i] / 255, 0.08, 0.5) * 0.5;
      // A soft darkening toward the tip: the flap curves down onto the body.
      const curve = 1 - 0.1 * smooth(y / tipY, 0.5, 1);
      flap[o] = clamp((flapPaper.data[o] * (1 - rim) + 246 * rim) * curve);
      flap[o + 1] = clamp((flapPaper.data[o + 1] * (1 - rim) + 232 * rim) * curve);
      flap[o + 2] = clamp((flapPaper.data[o + 2] * (1 - rim) + 204 * rim) * curve);
      flap[o + 3] = clamp(Math.round(flapPaper.data[o + 3] * m));
    }
  total += await save(sharp(flap, { raw: { width: W, height: fh, channels: 4 } }), "flap.webp");
  return total;
}

/** Drop stray specks: keep only the connected pieces of alpha that are at least `keep` of the largest one. */
function keepLargest(a: Buffer, w: number, h: number, keep: number) {
  const label = new Int32Array(w * h);
  const sizes: number[] = [0];
  const queue = new Int32Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (a[start] < 32 || label[start]) continue;
    const id = sizes.length;
    let head = 0,
      tail = 0,
      n = 0;
    queue[tail++] = start;
    label[start] = id;
    while (head < tail) {
      const i = queue[head++];
      n++;
      const x = i % w;
      const y = (i - x) / w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1])
        if (j >= 0 && !label[j] && a[j] >= 32) {
          label[j] = id;
          queue[tail++] = j;
        }
    }
    sizes.push(n);
  }
  const max = Math.max(...sizes);
  for (let i = 0; i < w * h; i++) if (label[i] && sizes[label[i]] < max * keep) a[i] = 0;
  // Faint pixels next to nothing kept also go.
  for (let i = 0; i < w * h; i++) if (!label[i] && a[i] > 0) {
    const x = i % w;
    const near = [i - 1, i + 1, i - w, i + w].some((j) => j >= 0 && j < w * h && Math.abs((j % w) - x) <= 1 && label[j] && sizes[label[j]] >= max * keep);
    if (!near) a[i] = 0;
  }
}

/**
 * Cut a subject out of a crop by a per-pixel alpha rule, close pin holes, drop specks, feather, remove the
 * background color bleeding into the soft edge (decontaminate against `bg`), then grade.
 */
async function cutout(
  file: string,
  region: { left: number; top: number; width: number; height: number },
  outW: number,
  alphaOf: (r: number, g: number, b: number, x: number, y: number) => number,
  grade: (r: number, g: number, b: number) => [number, number, number],
  opts: { close: number; bg: number; keep?: number },
): Promise<Sharp> {
  const crop = await rgba(sharp(path.join(SRC, file)).extract(region));
  const { w, h } = crop;
  const a = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      a[y * w + x] = clamp(Math.round(alphaOf(crop.data[o], crop.data[o + 1], crop.data[o + 2], x, y) * 255));
    }
  // Closing: blur, then pull the curve up so small holes fill; keep the sharper raw alpha where it is higher.
  const closed = await grey(sharp(a, { raw: { width: w, height: h, channels: 1 } }).blur(opts.close).linear(1.6, -0.25 * 255), w, h);
  for (let i = 0; i < w * h; i++) a[i] = Math.max(a[i], Math.min(closed[i], a[i] > 10 ? 255 : closed[i] > 230 ? 255 : 0));
  keepLargest(a, w, h, opts.keep ?? 0.03);
  const soft = await grey(sharp(a, { raw: { width: w, height: h, channels: 1 } }).blur(0.6), w, h);
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const al = Math.max(soft[i], 1) / 255;
    const dc = (c: number) => clamp((c - opts.bg * (1 - al)) / al);
    const t = Math.min(1, al * 1.4);
    const [r, g, b] = grade(
      crop.data[o] * (1 - t) + dc(crop.data[o]) * t,
      crop.data[o + 1] * (1 - t) + dc(crop.data[o + 1]) * t,
      crop.data[o + 2] * (1 - t) + dc(crop.data[o + 2]) * t,
    );
    out[o] = clamp(r);
    out[o + 1] = clamp(g);
    out[o + 2] = clamp(b);
    out[o + 3] = soft[i];
  }
  const trimmed: Raw = { data: out, w, h };
  const box = alphaBox(trimmed, 8);
  const pad = 6;
  const ext = {
    left: Math.max(0, box.left - pad),
    top: Math.max(0, box.top - pad),
    width: Math.min(w - Math.max(0, box.left - pad), box.width + pad * 2),
    height: Math.min(h - Math.max(0, box.top - pad), box.height + pad * 2),
  };
  return sharp(await fromRaw(trimmed).extract(ext).png().toBuffer()).resize(outW);
}

const lum = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;
const inCircle = (x: number, y: number, cx: number, cy: number, rr: number) => (x - cx) ** 2 + (y - cy) ** 2 < rr * rr;

async function decor(): Promise<number> {
  let total = 0;
  // Christmas: the long-needled twig at the top of the photo. Crop origin (1640, 0) in the 5040x3360 original.
  // Keep green needles anywhere; keep the dark brown twig inside the needles, but not inside the two cones and
  // the teasel head next to it.
  total += await save(
    await cutout(
      FIR,
      { left: 1640, top: 0, width: 920, height: 790 },
      620,
      (r, g, b, x, y) => {
        const L = lum(r, g, b);
        // The white table and its soft shadows are neutral (green excess 0 to 1); the needles are green. The
        // brown twig inside the needles is kept by its darkness, but not over the cones next to it.
        const blocked = inCircle(x, y, 25, 481, 195) || inCircle(x, y, 845, 523, 160) || (y > 690 && x < 600) || x > 870;
        // Gold on the cones is "green" by this measure too, so the red must also stay under the green.
        // Mixed edge pixels (needle plus white) fade with their brightness, which removes the pale fringe.
        const green = Math.min(smooth(g - (r + b) / 2, 1.5, 6), smooth(g - r, -2, 4)) * smooth(248 - L, 4, 60);
        const dark = blocked ? 0 : smooth(125 - L, 0, 30);
        return Math.max(green, dark);
      },
      (r, g, b) => {
        // Deep winter green in low warm light: less saturation, darker highlights.
        const L = lum(r, g, b);
        // The soft, out-of-focus needles are pale in the photo: compress the tones so the whole twig reads as
        // one dark living green, and push the chroma up a little to make up for it.
        const t = (28 + L * 0.48) / Math.max(L, 1);
        const sat = 1.35;
        return [(L + (r - L) * sat) * t * 0.92, (L + (g - L) * sat) * t, (L + (b - L) * sat) * t * 0.82];
      },
      { close: 1.2, bg: 244, keep: 0.05 },
    ),
    "fir.webp",
  );
  // Halloween: the dried oak leaf on black. Crop origin (560, 820) in the 3072x3072 original. The black is
  // keyed out by brightness; the leaf's shaded lobes stay half visible, as in the photo.
  total += await save(
    await cutout(
      OAK,
      { left: 560, top: 820, width: 1980, height: 1560 },
      620,
      // The lobes in deep shadow read as a blue smudge on cream paper, so they are keyed out with the black.
      (r, g, b) => smooth(Math.max(r, g, b), 34, 80),
      (r, g, b) => {
        // Remove the blue cast in the shadows; a darker, parched brown that sits in candlelight.
        const L = lum(r, g, b);
        return [(r * 0.62 + L * 0.4) * 0.86 + 6, (g * 0.6 + L * 0.28) * 0.84, (b * 0.3 + L * 0.18) * 0.8];
      },
      { close: 1.6, bg: 6, keep: 0.05 },
    ),
    "oak.webp",
  );
  // Congrats: the satin ribbon on white marble. Crop origin (0, 3470) in the 4480x6720 original. The marble
  // is neutral grey and the ribbon warm, so the key is warmth (red minus blue), which also drops its shadow.
  total += await save(
    await cutout(
      RIBBON,
      { left: 0, top: 3470, width: 2460, height: 3250 },
      520,
      (r, g, b) => {
        // The marble and the ribbon's own shadow sit at 0 to 3; the ribbon, sheen included, is 4 and up.
        return smooth(r - b, 3.5, 9);
      },
      (r, g, b) => {
        // Champagne deepened to old gold: more contrast so the satin folds read, highlights kept pale.
        const L = lum(r, g, b);
        const l = clamp((L - 185) * 1.8 + 165);
        return [l * 1.12 + 6, l * 0.88, l * 0.5];
      },
      { close: 1.6, bg: 236, keep: 0.05 },
    ),
    "ribbon.webp",
  );
  return total;
}

async function main() {
  for (const f of [PAPER, FIR, OAK, RIBBON])
    if (!fs.existsSync(path.join(SRC, f))) throw new Error(`Missing source photo ${path.join(SRC, f)}. Download it from the URL in docs/attributions/envelope.md, then run this script again.`);
  fs.mkdirSync(OUT, { recursive: true });
  const total = (await envelope()) + (await decor());
  console.log(`total ${Math.round(total / 1024)} KB`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
