/**
 * Builds the wood textures of the 3D box (components/player/box3d) into public/textures/box/.
 *
 *   npx tsx scripts/prepare-box-assets.ts
 *
 * Sources (CC0, Poly Haven, https://polyhaven.com/license), downloaded to .local-shots/box-src/ (ignored by Git):
 *   dark_wood      https://polyhaven.com/a/dark_wood       diff, nor_gl, rough (1k JPG)
 *   oak_veneer_01  https://polyhaven.com/a/oak_veneer_01   diff, nor_gl, rough (1k JPG)
 * Download with:
 *   Invoke-WebRequest https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/<id>/<id>_<map>_1k.jpg -OutFile .local-shots/box-src/<id>_<map>_1k.jpg
 *
 * Output (WebP, each under 400 KB):
 *   <wood>-diff, <wood>-nor, <wood>-rough   plain wood for the sides, lid edges and inside of the lid
 *     walnut = dark_wood; ebony = dark_wood stained near black; oak = oak_veneer_01 turned so the grain runs across
 *   <theme>-lid-diff, <theme>-lid-nor       the lid top with a carved border (the card covers the middle)
 *   <theme>-front-diff, <theme>-front-nor   the front panel with the carved scene and end grain at both ends
 * Carvings are SVG motifs drawn here, rasterized by sharp, blurred into a rounded recess, turned into a height
 * map and then a normal map (OpenGL convention, green up) blended onto the wood normal. The albedo darkens in
 * the recess, where old wax and dust collect.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = path.join(process.cwd(), ".local-shots", "box-src");
const OUT = path.join(process.cwd(), "public", "textures", "box");

const LID = { w: 1024, h: 720 };
const FRONT = { w: 1024, h: 400 };

type Theme = "christmas" | "halloween" | "congrats";
const WOOD: Record<Theme, "walnut" | "ebony" | "oak"> = { christmas: "walnut", halloween: "ebony", congrats: "oak" };

/** A tiny fixed-seed generator so the carvings are the same on every run. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const f = (n: number) => n.toFixed(1);

// ---------- motifs (white on black; white is carved away) ----------

/** A fir branch from (x0,y0) to (x1,y1): a stem with needles on both sides, shorter toward the tip. */
function firBranch(x0: number, y0: number, x1: number, y1: number, len: number, r: () => number) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const L = Math.hypot(dx, dy);
  const ux = dx / L;
  const uy = dy / L;
  const nx = -uy;
  const ny = ux;
  let d = `<path d="M${f(x0)} ${f(y0)} Q${f((x0 + x1) / 2 + nx * L * 0.06)} ${f((y0 + y1) / 2 + ny * L * 0.06)} ${f(x1)} ${f(y1)}" stroke-width="${f(len * 0.16)}"/>`;
  const steps = Math.floor(L / (len * 0.3));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const bow = Math.sin(t * Math.PI) * L * 0.06 * 0.5;
    const px = x0 + dx * t + nx * bow * 2;
    const py = y0 + dy * t + ny * bow * 2;
    const k = len * (1 - t * 0.55) * (0.85 + r() * 0.3);
    for (const side of [1, -1]) {
      const ax = ux * 0.55 + nx * side;
      const ay = uy * 0.55 + ny * side;
      const al = Math.hypot(ax, ay);
      d += `<path d="M${f(px)} ${f(py)} Q${f(px + (ax / al) * k * 0.5 + ux * k * 0.08)} ${f(py + (ay / al) * k * 0.5 + uy * k * 0.08)} ${f(px + (ax / al) * k)} ${f(py + (ay / al) * k)}" stroke-width="${f(len * 0.065)}"/>`;
    }
  }
  return d;
}

/** A pine cone hanging along angle `a`: rows of overlapping scales. */
function pineCone(cx: number, cy: number, s: number, a: number) {
  // An egg outline crossed by two families of spiral grooves, which leave the diamond scales of a real cone.
  const rx = s * 0.27;
  const ry = s * 0.5;
  const sw = f(s * 0.035);
  let d = `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(a)})">`;
  d += `<defs><clipPath id="c${Math.round(cx)}${Math.round(cy)}"><ellipse rx="${f(rx)}" ry="${f(ry)}"/></clipPath></defs>`;
  d += `<path d="M0 ${f(-ry)} L0 ${f(-ry - s * 0.16)}" stroke-width="${f(s * 0.06)}"/>`;
  d += `<ellipse rx="${f(rx)}" ry="${f(ry)}" stroke-width="${sw}"/>`;
  d += `<g clip-path="url(#c${Math.round(cx)}${Math.round(cy)})">`;
  for (let k = -5; k <= 5; k++) {
    const o = k * s * 0.13;
    d += `<path d="M${f(-rx)} ${f(o - rx * 0.9)} Q0 ${f(o + rx * 0.15)} ${f(rx)} ${f(o + rx * 0.9)}" stroke-width="${sw}"/>`;
    d += `<path d="M${f(rx)} ${f(o - rx * 0.9)} Q0 ${f(o + rx * 0.15)} ${f(-rx)} ${f(o + rx * 0.9)}" stroke-width="${sw}"/>`;
  }
  d += `</g></g>`;
  return d;
}

/** A pumpkin: ribs as overlapping ellipses, a curled stem and a leaf. */
function pumpkin(cx: number, cy: number, s: number) {
  // A lobed silhouette (five bulges) and the rib grooves inside it, curving with the body.
  const sw = f(s * 0.045);
  const W = s * 0.72;
  const top = cy - s * 0.44;
  const bot = cy + s * 0.46;
  let outline = `M${f(cx)} ${f(top + s * 0.04)}`;
  outline += ` C${f(cx + W * 0.55)} ${f(top - s * 0.06)} ${f(cx + W * 1.08)} ${f(cy - s * 0.3)} ${f(cx + W)} ${f(cy + s * 0.08)}`;
  outline += ` C${f(cx + W * 0.95)} ${f(bot - s * 0.02)} ${f(cx + W * 0.45)} ${f(bot + s * 0.04)} ${f(cx)} ${f(bot - s * 0.04)}`;
  outline += ` C${f(cx - W * 0.45)} ${f(bot + s * 0.04)} ${f(cx - W * 0.95)} ${f(bot - s * 0.02)} ${f(cx - W)} ${f(cy + s * 0.08)}`;
  outline += ` C${f(cx - W * 1.08)} ${f(cy - s * 0.3)} ${f(cx - W * 0.55)} ${f(top - s * 0.06)} ${f(cx)} ${f(top + s * 0.04)} Z`;
  let d = `<path d="${outline}" stroke-width="${sw}"/>`;
  for (const k of [-0.62, -0.28, 0.28, 0.62]) {
    const x = cx + k * W;
    const bulge = k * W * 0.35;
    d += `<path d="M${f(cx + k * W * 0.25)} ${f(top + s * 0.08)} Q${f(x + bulge)} ${f(cy)} ${f(cx + k * W * 0.3)} ${f(bot - s * 0.06)}" stroke-width="${sw}"/>`;
  }
  d += `<path d="M${f(cx)} ${f(cy - s * 0.48)} q${f(s * 0.02)} ${f(-s * 0.2)} ${f(s * 0.14)} ${f(-s * 0.26)}" stroke-width="${f(s * 0.1)}"/>`;
  d += `<path d="M${f(cx + s * 0.05)} ${f(cy - s * 0.55)} q${f(-s * 0.3)} ${f(-s * 0.2)} ${f(-s * 0.42)} ${f(s * 0.02)} q${f(s * 0.26)} ${f(s * 0.06)} ${f(s * 0.42)} ${f(-s * 0.02)}" fill="white" stroke="none"/>`;
  return d;
}

/** A bat in flight (silhouette). */
function bat(cx: number, cy: number, s: number, a: number) {
  return `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(a)}) scale(${(s / 100).toFixed(3)})"><path fill="white" stroke="none" d="M0 -6 C3 -14 6 -14 7 -8 C14 -12 26 -26 50 -22 C42 -16 40 -8 44 2 C36 -4 30 -2 26 6 C20 -2 14 -2 10 6 C6 2 3 4 0 10 C-3 4 -6 2 -10 6 C-14 -2 -20 -2 -26 6 C-30 -2 -36 -4 -44 2 C-40 -8 -42 -16 -50 -22 C-26 -26 -14 -12 -7 -8 C-6 -14 -3 -14 0 -6 Z"/></g>`;
}

/** A laurel branch along an arc: a stem with paired leaves. */
function laurelArc(cx: number, cy: number, R: number, a0: number, a1: number, leaf: number, ry = 1) {
  let d = "";
  const n = 64;
  let stem = "";
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    stem += `${i ? "L" : "M"}${f(cx + Math.cos(a) * R)} ${f(cy + Math.sin(a) * R * ry)} `;
  }
  d += `<path d="${stem}" stroke-width="${f(leaf * 0.12)}"/>`;
  const count = Math.max(4, Math.round((Math.abs(a1 - a0) * R) / (leaf * 0.62)));
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 0.6);
    const a = a0 + (a1 - a0) * t;
    const px = cx + Math.cos(a) * R;
    const py = cy + Math.sin(a) * R * ry;
    const tangent = (Math.atan2(Math.cos(a) * ry, -Math.sin(a)) * 180) / Math.PI * Math.sign(a1 - a0);
    const k = leaf * (1 - t * 0.35);
    for (const side of [1, -1]) {
      d += `<ellipse cx="0" cy="${f(-k * 0.5)}" rx="${f(k * 0.2)}" ry="${f(k * 0.5)}" fill="white" stroke="none" transform="translate(${f(px)} ${f(py)}) rotate(${f(tangent + side * 38 - 90 + (side > 0 ? 0 : 0))})"/>`;
    }
  }
  return d;
}

/** A thin double border line, carved as a groove. */
function border(w: number, h: number, inset: number, sw: number) {
  return `<rect x="${inset}" y="${inset}" width="${w - inset * 2}" height="${h - inset * 2}" rx="${sw * 3}" fill="none" stroke-width="${sw}"/>`;
}

function svg(w: number, h: number, body: string) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="black"/><g stroke="white" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`,
  );
}

function lidMotif(theme: Theme): Buffer {
  const { w, h } = LID;
  const r = rng(theme.length * 97);
  let b = border(w, h, 34, 7);
  if (theme === "christmas") {
    // Fir sprigs with cones in the four corners, a sprig along each long edge.
    for (const [x, y, sx, sy] of [
      [70, 70, 1, 1],
      [w - 70, 70, -1, 1],
      [70, h - 70, 1, -1],
      [w - 70, h - 70, -1, -1],
    ]) {
      b += firBranch(x, y, x + sx * 210, y + sy * 26, 38, r);
      b += firBranch(x, y, x + sx * 26, y + sy * 190, 36, r);
      b += pineCone(x + sx * 46, y + sy * 46, 64, sx * sy > 0 ? -45 : 45);
    }
    b += firBranch(w / 2 - 150, 70, w / 2 + 150, 70, 30, r);
    b += firBranch(w / 2 + 150, h - 70, w / 2 - 150, h - 70, 30, r);
  } else if (theme === "halloween") {
    for (const [x, y] of [
      [92, 98],
      [w - 92, 98],
      [92, h - 98],
      [w - 92, h - 98],
    ]) b += pumpkin(x, y, 84);
    b += bat(w / 2 - 170, 74, 58, -8) + bat(w / 2, 66, 70, 4) + bat(w / 2 + 170, 78, 52, 10);
    b += bat(w / 2 - 120, h - 72, 50, 6) + bat(w / 2 + 120, h - 70, 56, -6);
    b += bat(64, h / 2, 46, 80) + bat(w - 64, h / 2, 46, -80);
  } else {
    // A laurel frame: two branches meeting at the top and the bottom middle, plus an inner gold-inlay groove.
    b += border(w, h, 60, 4);
    b += laurelArc(w / 2, h / 2, w * 0.5 - 92, Math.PI * 0.52, Math.PI * 1.48, 52, (h - 184) / (w - 184));
    b += laurelArc(w / 2, h / 2, w * 0.5 - 92, Math.PI * 0.48, -Math.PI * 0.48, 52, (h - 184) / (w - 184));
  }
  return svg(w, h, b);
}

function frontMotif(theme: Theme): Buffer {
  const { w, h } = FRONT;
  const r = rng(theme.length * 31 + 7);
  let b = border(w, h, 30, 6);
  if (theme === "christmas") {
    b += firBranch(w / 2 - 30, h / 2 + 10, 120, h / 2 - 60, 46, r);
    b += firBranch(w / 2 - 20, h / 2 + 20, 150, h / 2 + 95, 40, r);
    b += firBranch(w / 2 + 30, h / 2 + 10, w - 120, h / 2 - 60, 46, r);
    b += firBranch(w / 2 + 20, h / 2 + 20, w - 150, h / 2 + 95, 40, r);
    b += pineCone(w / 2 - 44, h / 2 + 52, 96, 18) + pineCone(w / 2 + 44, h / 2 + 52, 96, -18) + pineCone(w / 2, h / 2 + 40, 84, 0);
  } else if (theme === "halloween") {
    b += pumpkin(w / 2, h / 2 + 46, 168) + pumpkin(w / 2 - 210, h / 2 + 78, 116) + pumpkin(w / 2 + 210, h / 2 + 78, 116);
    b += bat(150, 110, 84, -12) + bat(w - 150, 100, 92, 14) + bat(w / 2 - 330, 220, 54, 6) + bat(w / 2 + 330, 210, 60, -8) + bat(w / 2, 82, 62, 2);
  } else {
    b += laurelArc(w / 2, h / 2 + 10, 150, Math.PI * 0.55, Math.PI * 1.45, 50);
    b += laurelArc(w / 2, h / 2 + 10, 150, Math.PI * 0.45, -Math.PI * 0.45, 50);
    b += `<path d="M${w / 2 - 40} ${h / 2 + 160} q40 -24 80 0" stroke-width="8"/>`;
    // Sprigs running out to both ends.
    b += laurelArc(w / 2 - 520, h / 2 + 2600, 2600, -Math.PI * 0.5 + 0.12, -Math.PI * 0.5 + 0.03, 40);
    b += laurelArc(w / 2 + 520, h / 2 + 2600, 2600, -Math.PI * 0.5 - 0.12, -Math.PI * 0.5 - 0.03, 40);
  }
  return svg(w, h, b);
}

// ---------- raster helpers ----------

async function raw(input: ReturnType<typeof sharp>, w: number, h: number, channels: 1 | 3) {
  const img = input.resize(w, h, { fit: "cover" });
  const { data } = await (channels === 1 ? img.greyscale() : img.removeAlpha()).raw().toBuffer({ resolveWithObject: true });
  return data;
}

async function writeWebp(name: string, data: Buffer, w: number, h: number, channels: 3, quality: number) {
  const file = path.join(OUT, `${name}.webp`);
  await sharp(data, { raw: { width: w, height: h, channels } }).webp({ quality, effort: 6 }).toFile(file);
  const size = fs.statSync(file).size;
  console.log(`${name}.webp  ${(size / 1024).toFixed(0)} KB`);
  if (size > 400 * 1024) throw new Error(`${name}.webp is over 400 KB. Lower the quality in scripts/prepare-box-assets.ts.`);
}

function src(id: string, map: string) {
  const p = path.join(SRC, `${id}_${map}_1k.jpg`);
  if (!fs.existsSync(p)) throw new Error(`Missing ${p}. Download it from Poly Haven (see the header of this script).`);
  return p;
}

/** Turns a GL normal map 90 degrees clockwise: the image and the vectors in it. */
function rotateNormalCW(data: Buffer, w: number, h: number) {
  // sharp already rotated the pixels; turn the tangent-space vectors with them: (a, b) -> (b, -a).
  const out = Buffer.from(data);
  for (let i = 0; i < w * h; i++) {
    out[i * 3] = data[i * 3 + 1];
    out[i * 3 + 1] = 255 - data[i * 3];
  }
  return out;
}

async function woodSet(name: "walnut" | "ebony" | "oak") {
  const id = name === "oak" ? "oak_veneer_01" : "dark_wood";
  const rot = name === "oak" ? 90 : 0;
  const N = 1024;
  let diff = sharp(src(id, "diff")).rotate(rot);
  if (name === "ebony") diff = diff.modulate({ brightness: 0.42, saturation: 0.35 }).gamma(1.25).linear(1.08, -2);
  if (name === "walnut") diff = diff.modulate({ brightness: 0.78, saturation: 0.72, hue: -6 });
  if (name === "oak") diff = diff.modulate({ brightness: 0.95, saturation: 0.85 });
  const d = await raw(diff, N, N, 3);
  let n = await raw(sharp(src(id, "nor_gl")).rotate(rot), N, N, 3);
  if (rot) n = rotateNormalCW(n, N, N);
  const rr = await raw(sharp(src(id, "rough")).rotate(rot), N, N, 3);
  return { d, n, rr, N };
}

/** Bakes a carved panel: a crop of the wood with the motif cut into it. */
async function carve(
  wood: { d: Buffer; n: Buffer; N: number },
  motif: Buffer,
  w: number,
  h: number,
  name: string,
  endGrain: boolean,
  depth: number,
) {
  // The motif, softened into a rounded V-groove: a sharp mask and a wide blurred height.
  const sharpMask = await raw(sharp(motif).blur(1.2), w, h, 1);
  const height = await raw(sharp(motif).blur(3.2), w, h, 1);
  const N = wood.N;
  const oy = Math.floor((N - h) / 2);
  const diff = Buffer.alloc(w * h * 3);
  const nor = Buffer.alloc(w * h * 3);
  const H = (x: number, y: number) => height[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const si = ((y + oy) * N + Math.min(N - 1, x)) * 3;
      const m = sharpMask[i] / 255;
      // The end grain of the side boards shows at both ends of the front (a box joint).
      const eg = endGrain ? Math.max(0, 1 - Math.min(x, w - 1 - x) / 22) : 0;
      const egRing = eg > 0 ? 0.82 + 0.18 * Math.sin((y * 0.9 + Math.sin(y * 0.07) * 6) * 0.9) : 1;
      const dark = (1 - 0.3 * m) * (eg > 0 ? 0.72 * egRing : 1);
      for (let c = 0; c < 3; c++) diff[i * 3 + c] = Math.max(0, Math.min(255, wood.d[si + c] * dark));
      // Height: recessed where the motif is. Normal from the height slope (GL: green up = -image y).
      const hx = (H(x + 1, y) - H(x - 1, y)) * -depth;
      const hy = (H(x, y + 1) - H(x, y - 1)) * -depth;
      let cx = -hx;
      let cy = hy;
      // Blend onto the wood normal (UDN), and the end grain gets its own crosswise ripple.
      const wx = (wood.n[si] / 255) * 2 - 1;
      const wy = (wood.n[si + 1] / 255) * 2 - 1;
      const wz = (wood.n[si + 2] / 255) * 2 - 1;
      if (eg > 0) cy += Math.cos(y * 0.9) * 0.12 * eg;
      let nx = wx + cx;
      let ny = wy + cy;
      let nz = wz;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      nor[i * 3] = Math.round((nx * 0.5 + 0.5) * 255);
      nor[i * 3 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nor[i * 3 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      cx = cy = 0;
    }
  }
  await writeWebp(`${name}-diff`, diff, w, h, 3, 80);
  await writeWebp(`${name}-nor`, nor, w, h, 3, 88);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const woods = { walnut: await woodSet("walnut"), ebony: await woodSet("ebony"), oak: await woodSet("oak") };
  for (const [name, set] of Object.entries(woods)) {
    await writeWebp(`${name}-diff`, set.d, set.N, set.N, 3, 80);
    if (name !== "ebony") {
      await writeWebp(`${name}-nor`, set.n, set.N, set.N, 3, 86);
      await writeWebp(`${name}-rough`, set.rr, set.N, set.N, 3, 70);
    }
  }
  for (const theme of ["christmas", "halloween", "congrats"] as Theme[]) {
    const wood = woods[WOOD[theme]];
    await carve(wood, lidMotif(theme), LID.w, LID.h, `${theme}-lid`, false, theme === "congrats" ? 5 : 6.5);
    await carve(wood, frontMotif(theme), FRONT.w, FRONT.h, `${theme}-front`, true, theme === "congrats" ? 5 : 6.5);
  }
  // Keep the motif sources for review (not shipped).
  const review = path.join(process.cwd(), ".local-shots", "box-src", "motifs");
  fs.mkdirSync(review, { recursive: true });
  for (const theme of ["christmas", "halloween", "congrats"] as Theme[]) {
    await sharp(lidMotif(theme)).png().toFile(path.join(review, `${theme}-lid.png`));
    await sharp(frontMotif(theme)).png().toFile(path.join(review, `${theme}-front.png`));
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
