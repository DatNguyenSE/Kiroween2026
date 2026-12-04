/**
 * Builds the carton box scene pictures into public/photo/carton/.
 *
 *   npx tsx scripts/prepare-carton.ts
 *
 * Sources (photos made by the Wish & Dread team, kept in .local-shots/user-ref/, ignored by Git; PNG files
 * despite the .jpg names):
 *   table.jpg       515 x 537   dark room, pale tablecloth table lit from above
 *   box-closed.jpg  1536 x 1024 closed carton, alpha
 *   box-open.jpg    1024 x 682  open carton on WHITE (keyed out here)
 *   box-head.jpg    1536 x 1024 the same open carton with a man's head and fingers over the front edge, alpha
 * Optional: .local-shots/photo-src/garland.png (a cut-out pine garland, see docs/attributions/carton.md).
 *
 * Every box layer shares one canvas (BOX_W x BOX_H) with the box base centred at BASE_CX and its bottom at
 * BASE_Y, BASE_W wide, so the closed, open and head layers swap without a jump. The open and head photos are
 * the same composition at 1x and 1.5x, so the head is split from the box by differencing the two.
 *
 * Output (WebP, each under 400 KB):
 *   table.webp            the room upscaled 2x (lanczos + grain), for tall screens
 *   table-wide.webp       2000 x 1250, the room with blur-extended dark walls, for wide screens
 *   table-{christmas,halloween}.webp, table-wide-{christmas,halloween}.webp   the decorated rooms (rooms())
 *   box-closed.webp       closed carton, graded, contact shadow baked in
 *   box-open.webp         open carton (with side flaps), graded, contact shadow
 *   box-open-body.webp    open carton without the side flaps (for the CSS flap fold)
 *   flap-left.webp, flap-right.webp   the side flaps alone, same canvas (hinge positions in FLAPS below)
 *   box-open-front.webp   the front wall alone, drawn over the head so it rises from behind it
 *   head.webp             the head alone (no fingers), same canvas, at its final position
 *   fingers.webp          the fingers over the front edge alone, same canvas
 *   garland-closed.webp, garland-open.webp   (only when the garland source exists)
 */
import fs from "node:fs";
import path from "node:path";
import sharp, { type Sharp } from "sharp";

const SRC = path.join(process.cwd(), ".local-shots", "user-ref");
const GARLAND_SRC = path.join(process.cwd(), ".local-shots", "photo-src", "garland.png");
const OUT = path.join(process.cwd(), "public", "photo", "carton");

/** The shared box canvas. The head photo maps 1536 -> BOX_W. */
export const BOX_W = 1200;
export const BOX_H = 800;
const K = BOX_W / 1536;
/** Base of the open and head box in head-photo pixels: x 362..1174, bottom 926. */
const BASE_CX = Math.round(((362 + 1174) / 2) * K);
const BASE_W = Math.round((1174 - 362) * K);
const BASE_Y = Math.round(926 * K);
/** Front wall top edge in head-photo pixels (fingers sit on it). */
const FRONT_TOP = Math.round(462 * K);
const FRONT_X0 = Math.round(316 * K);
const FRONT_X1 = Math.round(1222 * K);

type Raw = { data: Buffer; w: number; h: number };

async function raw(img: Sharp): Promise<Raw> {
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}
const clamp = (v: number, a = 0, b = 255) => Math.max(a, Math.min(b, v));
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

async function save(name: string, r: Raw, quality = 80) {
  const file = path.join(OUT, name);
  await sharp(r.data, { raw: { width: r.w, height: r.h, channels: 4 } })
    .webp({ quality, alphaQuality: 90, effort: 6 })
    .toFile(file);
  const kb = fs.statSync(file).size / 1024;
  console.log(`${name.padEnd(22)} ${r.w}x${r.h} ${kb.toFixed(0)} KB`);
  if (kb > 400) throw new Error(`${name} is ${kb.toFixed(0)} KB, over the 400 KB budget. Lower the quality.`);
}

/** Mean luminance of the opaque pixels. */
function meanLum(r: Raw) {
  let s = 0;
  let n = 0;
  for (let i = 0; i < r.w * r.h; i++) {
    const a = r.data[i * 4 + 3];
    if (a < 200) continue;
    if (Math.max(r.data[i * 4], r.data[i * 4 + 1], r.data[i * 4 + 2]) < 50) continue; // skip the dark inside
    s += 0.299 * r.data[i * 4] + 0.587 * r.data[i * 4 + 1] + 0.114 * r.data[i * 4 + 2];
    n++;
  }
  return s / Math.max(1, n);
}

/**
 * Grade to the room: warm overhead light, darker toward the bottom of the box, a little desaturated.
 * `gain` scales the overall level so the closed and open photos match.
 */
function grade(r: Raw, top: number, bottom: number, gain: number, falloff = 0.42) {
  const tint = [1.0, 0.9, 0.74];
  for (let y = 0; y < r.h; y++) {
    const t = clamp((y - top) / Math.max(1, bottom - top), 0, 1);
    const light = gain * (1.0 - falloff * t * t) * 0.86;
    for (let x = 0; x < r.w; x++) {
      const i = (y * r.w + x) * 4;
      if (r.data[i + 3] === 0) continue;
      const R = r.data[i];
      const G = r.data[i + 1];
      const B = r.data[i + 2];
      const L = 0.299 * R + 0.587 * G + 0.114 * B;
      const sat = 0.82;
      for (let c = 0; c < 3; c++) {
        const v = [R, G, B][c];
        r.data[i + c] = clamp((L + (v - L) * sat) * light * tint[c]);
      }
    }
  }
}

function blank(w = BOX_W, h = BOX_H): Raw {
  return { data: Buffer.alloc(w * h * 4), w, h };
}

/** Draw src over dst (straight alpha). */
function over(dst: Raw, src: Raw) {
  for (let i = 0; i < dst.w * dst.h; i++) {
    const sa = src.data[i * 4 + 3] / 255;
    if (sa === 0) continue;
    const da = dst.data[i * 4 + 3] / 255;
    const oa = sa + da * (1 - sa);
    for (let c = 0; c < 3; c++) {
      dst.data[i * 4 + c] = clamp(
        (src.data[i * 4 + c] * sa + dst.data[i * 4 + c] * da * (1 - sa)) / Math.max(1e-6, oa),
      );
    }
    dst.data[i * 4 + 3] = clamp(oa * 255);
  }
}

/** A soft contact shadow on the cloth under the base: a tight dark core and a wide soft falloff. */
async function contactShadow(): Promise<Raw> {
  const w = BASE_W;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${BOX_W}" height="${BOX_H}">
    <defs>
      <filter id="wide" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="26"/></filter>
      <filter id="core" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="6"/></filter>
    </defs>
    <ellipse cx="${BASE_CX}" cy="${BASE_Y - 4}" rx="${w * 0.62}" ry="${34}" fill="#0b0703" fill-opacity="0.55" filter="url(#wide)"/>
    <rect x="${BASE_CX - w / 2 - 6}" y="${BASE_Y - 10}" width="${w + 12}" height="16" rx="8" fill="#050302" fill-opacity="0.85" filter="url(#core)"/>
  </svg>`;
  return raw(sharp(Buffer.from(svg)));
}

/** Key the white background out of the open photo, feather the edge and remove the white fringe. */
async function keyedOpen(): Promise<Raw> {
  const r = await raw(sharp(path.join(SRC, "box-open.jpg")));
  for (let i = 0; i < r.w * r.h; i++) {
    const R = r.data[i * 4];
    const G = r.data[i * 4 + 1];
    const B = r.data[i * 4 + 2];
    const m = Math.min(R, G, B);
    // Distance from white: cardboard is at most ~190, the background ~250+.
    const a = 1 - smooth(214, 246, m);
    r.data[i * 4 + 3] = clamp(a * 255);
    if (a > 0 && a < 1) {
      // Un-premultiply against white so edge pixels lose their white halo.
      for (let c = 0; c < 3; c++) r.data[i * 4 + c] = clamp((r.data[i * 4 + c] - (1 - a) * 255) / a);
    }
  }
  // Erode the edge one step (blur the alpha, then push it back) to drop the last fringe.
  const alpha = Buffer.alloc(r.w * r.h);
  for (let i = 0; i < r.w * r.h; i++) alpha[i] = r.data[i * 4 + 3];
  const blurred = await sharp(alpha, { raw: { width: r.w, height: r.h, channels: 1 } }).blur(0.8).extractChannel(0).raw().toBuffer();
  for (let i = 0; i < r.w * r.h; i++) r.data[i * 4 + 3] = clamp((blurred[i] - 40) * 1.2);
  return r;
}

async function onCanvas(img: Sharp, width: number, left: number, top: number): Promise<Raw> {
  const buf = await img.resize({ width, kernel: "lanczos3" }).png().toBuffer();
  return raw(
    sharp({ create: { width: BOX_W, height: BOX_H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([
      { input: buf, left, top },
    ]),
  );
}

function maskRegion(r: Raw, keep: (x: number, y: number) => number) {
  const out = blank(r.w, r.h);
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      const i = (y * r.w + x) * 4;
      const k = keep(x, y);
      if (k <= 0) continue;
      r.data.copy(out.data, i, i, i + 3);
      out.data[i + 3] = clamp(r.data[i + 3] * k);
    }
  return out;
}

/** Hinge lines of the side flaps on the box canvas (from the open photo, 1024 px wide, scaled). */
const S = BOX_W / 1024;
export const FLAPS = {
  left: { top: [297 * S, 189 * S], bottom: [236 * S, 306 * S] },
  right: { top: [727 * S, 189 * S], bottom: [788 * S, 306 * S] },
};
function hingeX(side: "left" | "right", y: number) {
  const h = FLAPS[side];
  const t = (y - h.top[1]) / (h.bottom[1] - h.top[1]);
  return h.top[0] + (h.bottom[0] - h.top[0]) * t;
}

async function table() {
  const src = sharp(path.join(SRC, "table.jpg")).removeAlpha();
  const { width = 515, height = 537 } = await src.metadata();
  const grain = (w: number, h: number, amount: number) => {
    const g = Buffer.alloc(w * h * 4);
    let s = 12345;
    for (let i = 0; i < w * h; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = 128 + ((s / 4294967296 - 0.5) * amount);
      g[i * 4] = g[i * 4 + 1] = g[i * 4 + 2] = clamp(v);
      g[i * 4 + 3] = 255;
    }
    return sharp(g, { raw: { width: w, height: h, channels: 4 } }).blur(0.5).png().toBuffer();
  };
  // Tall: 2x lanczos, light sharpen, film grain (overlay).
  const tw = width * 2;
  const th = height * 2;
  const tall = await sharp(path.join(SRC, "table.jpg"))
    .removeAlpha()
    .resize(tw, th, { kernel: "lanczos3" })
    .sharpen({ sigma: 0.6 })
    .composite([{ input: await grain(tw, th, 22), blend: "overlay" }])
    .png()
    .toBuffer();
  await save("table.webp", await raw(sharp(tall)), 82);

  // Wide: the team's widened room (table-wide.png, made in Canva/Gemini from table.jpg) when present.
  const widePath = path.join(SRC, "table-wide.png");
  if (fs.existsSync(widePath)) {
    const ww = 2000;
    const src2 = sharp(widePath).removeAlpha();
    const m = await src2.metadata();
    const wh = Math.round((ww * (m.height ?? 768)) / (m.width ?? 1376));
    const base = await src2.resize(ww, wh, { kernel: "lanczos3" }).png().toBuffer();
    // Paint out the generator's sparkle mark near the bottom right corner with a feathered patch from just left of it.
    const sx = Math.round(ww * 0.885);
    const sy = Math.round(wh * 0.8);
    const ps = Math.round(ww * 0.06);
    const patch = await sharp(base).extract({ left: sx - ps, top: sy, width: ps, height: ps }).blur(2).png().toBuffer();
    const feather = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${ps}" height="${ps}"><defs><radialGradient id="f"><stop offset="0.55" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#f)"/></svg>`);
    const soft = await sharp(patch).composite([{ input: feather, blend: "dest-in" }]).png().toBuffer();
    const out = await sharp(base)
      .composite([{ input: soft, left: sx, top: sy }, { input: await grain(ww, wh, 14), blend: "overlay" }])
      .png()
      .toBuffer();
    await save("table-wide.webp", await raw(sharp(out)), 80);
    return;
  }
  // Fallback: the tall plate centred on 2000 x 1250, with the side walls blur-extended and falling off to dark.
  const WW = 2000;
  const WH = 1250;
  const plateW = Math.round((tw * WH) / th);
  const plate = await sharp(tall).resize(plateW, WH, { kernel: "lanczos3" }).png().toBuffer();
  const side = Math.ceil((WW - plateW) / 2);
  // Background: the plate stretched to full width and heavily blurred, then darkened toward the sides.
  const bg = await sharp(tall).resize(WW, WH, { fit: "fill" }).blur(60).modulate({ brightness: 0.2 }).png().toBuffer();
  const fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${plateW}" height="${WH}">
    <defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.3" stop-color="#fff" stop-opacity="1"/>
      <stop offset="0.7" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
  const plateFaded = await sharp(plate).composite([{ input: fade, blend: "dest-in" }]).png().toBuffer();
  const vignette = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WW}" height="${WH}">
    <defs><radialGradient id="v" cx="0.5" cy="0.45" r="0.72">
      <stop offset="0.45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.85"/>
    </radialGradient></defs><rect width="100%" height="100%" fill="url(#v)"/></svg>`);
  const wide = await sharp(bg)
    .composite([
      { input: plateFaded, left: side, top: 0 },
      { input: vignette },
      { input: await grain(WW, WH, 18), blend: "overlay" },
    ])
    .png()
    .toBuffer();
  await save("table-wide.webp", await raw(sharp(wide)), 78);
}

async function boxes() {
  const shadow = await contactShadow();

  // Open box: keyed, 1024 -> BOX_W on the shared canvas (the photo frame maps 1:1).
  const keyed = await keyedOpen();
  const keyedPng = await sharp(keyed.data, { raw: { width: keyed.w, height: keyed.h, channels: 4 } }).png().toBuffer();
  const open = await onCanvas(sharp(keyedPng), BOX_W, 0, 0);
  const openLum = meanLum(open);

  // Closed box: base 200..1340 (1140 px) bottom 886 in its photo; scale to BASE_W and align the base.
  const cScale = BASE_W / 1140;
  const cW = Math.round(1536 * cScale);
  const closed = await onCanvas(
    sharp(path.join(SRC, "box-closed.jpg")),
    cW,
    Math.round(BASE_CX - 770 * cScale),
    Math.round(BASE_Y - 886 * cScale),
  );
  const closedTop = Math.round(BASE_Y - (886 - 279) * cScale);
  grade(closed, closedTop, BASE_Y, openLum / meanLum(closed));

  const openTop = Math.round(186 * S);
  grade(open, openTop, BASE_Y, 1);

  const withShadow = (layer: Raw) => {
    const out = blank();
    shadow.data.copy(out.data);
    over(out, layer);
    return out;
  };
  await save("box-closed.webp", withShadow(closed));
  await save("box-open.webp", withShadow(open));

  const flapK = (side: "left" | "right") => (x: number, y: number) => {
    if (y > 420 * S) return 0;
    const hx = hingeX(side, y);
    return side === "left" ? smooth(hx + 1.5, hx - 1.5, x) : smooth(hx - 1.5, hx + 1.5, x);
  };
  await save("flap-left.webp", maskRegion(open, flapK("left")));
  await save("flap-right.webp", maskRegion(open, flapK("right")));
  await save("box-open-body.webp", withShadow(maskRegion(open, (x, y) => 1 - flapK("left")(x, y) - flapK("right")(x, y))));

  // Front wall: everything below the front top edge between the wall sides.
  const front = maskRegion(open, (x, y) => (x >= FRONT_X0 && x <= FRONT_X1 ? smooth(FRONT_TOP - 1, FRONT_TOP + 1, y) : 0));
  await save("box-open-front.webp", front);

  // Head and fingers: the head photo where it differs from the open photo.
  const head = await onCanvas(sharp(path.join(SRC, "box-head.jpg")), BOX_W, 0, 0);
  const openRawPhoto = await onCanvas(sharp(path.join(SRC, "box-open.jpg")).removeAlpha(), BOX_W, 0, 0);
  const diff = Buffer.alloc(BOX_W * BOX_H);
  for (let i = 0; i < BOX_W * BOX_H; i++) {
    if (head.data[i * 4 + 3] < 20) continue;
    let d = 0;
    for (let c = 0; c < 3; c++) d += Math.abs(head.data[i * 4 + c] - openRawPhoto.data[i * 4 + c]);
    // Inside the dark box both photos are near black, so a dim face differs only a little there.
    const x = i % BOX_W;
    const y = Math.floor(i / BOX_W);
    const inside = x > 350 * K && x < 1190 * K && y > 270 * K && y < 475 * K;
    diff[i] = clamp((d - (inside ? 28 : 120)) * 2);
  }
  // Close small holes and feather: blur then re-threshold softly.
  const soft = await sharp(diff, { raw: { width: BOX_W, height: BOX_H, channels: 1 } }).blur(2.2).extractChannel(0).raw().toBuffer();
  const face = { cx: 776 * K, cy: 360 * K, rx: 205 * K, ry: 260 * K };
  const isFinger = (x: number, y: number) => {
    if (y < 410 * K || y > 505 * K) return 0;
    const dx = (x - face.cx) / face.rx;
    const dy = (y - face.cy) / face.ry;
    return dx * dx + dy * dy > 1 ? 1 : 0;
  };
  const headK = (x: number, y: number) => {
    const i = y * BOX_W + x;
    // Keep only the head column (drops stray bits on the inner side walls).
    if (x < 560 * K || x > 995 * K) return 0;
    let m = smooth(60, 170, soft[i]) * (head.data[i * 4 + 3] / 255);
    // Fill the dark eye sockets: inside the box the head silhouette is solid.
    const ex = (x - 777 * K) / (190 * K);
    const ey = (y - 330 * K) / (250 * K);
    const e = ex * ex + ey * ey;
    if (y > 262 * K && y < FRONT_TOP && e < 1) m = Math.max(m, smooth(1, 0.9, e) * (head.data[i * 4 + 3] / 255));
    // The back rim line differs between the two photos: keep only what lies on the head there.
    if (y > 274 * K && y < 292 * K && e > 1.04) m = 0;
    if (y >= FRONT_TOP + 2) m = 0;
    return m * (1 - isFinger(x, y));
  };
  const fingerK = (x: number, y: number) => {
    const i = y * BOX_W + x;
    return smooth(60, 170, soft[i]) * isFinger(x, y);
  };
  const headLayer = maskRegion(head, headK);
  const fingerLayer = maskRegion(head, fingerK);
  // The head sits in the dark box: cold and dim, darker at the bottom.
  grade(headLayer, Math.round(114 * K), FRONT_TOP, 1.5, 0.12);
  grade(fingerLayer, Math.round(410 * K), FRONT_TOP + 20, 1.0, 0.1);
  await save("head.webp", headLayer);
  await save("fingers.webp", fingerLayer);

  // Review composite (not shipped): table + head stack, to judge the alignment.
  const stack = withShadow(open);
  over(stack, headLayer);
  over(stack, front);
  over(stack, fingerLayer);
  await sharp(stack.data, { raw: { width: BOX_W, height: BOX_H, channels: 4 } })
    .flatten({ background: "#6b5a43" })
    .png()
    .toFile(path.join(process.cwd(), ".local-shots", "review", "carton-stack.png"));

  if (fs.existsSync(GARLAND_SRC)) await garland(closedTop);
  else console.log("garland: no source at .local-shots/photo-src/garland.png, skipped");
}

/** The cut-out pine garland draped across the front of the closed and open boxes. */
async function garland(closedTop: number) {
  const g = sharp(GARLAND_SRC);
  const meta = await g.metadata();
  const gw = Math.round(BASE_W * 1.12);
  const gh = Math.round(((meta.height ?? 100) / (meta.width ?? 100)) * gw);
  const make = async (topY: number, name: string) => {
    const left = Math.round(BASE_CX - gw / 2);
    const top = Math.round(topY - gh / 2);
    const layer = await onCanvas(sharp(GARLAND_SRC), gw, left, top);
    grade(layer, top, top + gh, 0.95);
    // Shadow of the garland on the box front.
    const sh = blank();
    for (let i = 0; i < BOX_W * BOX_H; i++) sh.data[i * 4 + 3] = Math.round(layer.data[i * 4 + 3] * 0.55);
    const shPng = await sharp(sh.data, { raw: { width: BOX_W, height: BOX_H, channels: 4 } }).blur(7).png().toBuffer();
    const shadow = await raw(sharp({ create: { width: BOX_W, height: BOX_H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: shPng, left: 0, top: 10 }]));
    over(shadow, layer);
    await save(name, shadow);
  };
  await make(closedTop + Math.round((BASE_Y - closedTop) * 0.36), "garland-closed.webp");
  await make(FRONT_TOP + Math.round((BASE_Y - FRONT_TOP) * 0.3), "garland-open.webp");
}

/**
 * The decorated rooms, one per theme (team decision 2026-12-04): the same room and table, dressed for
 * Christmas or Halloween. Sources room-{christmas,halloween}.png (1678 x 937, AI-assisted, made by the team
 * from table-wide.png). A centred crop keeps the table exactly where table.webp and table-wide.webp put it, so
 * the box and the card positions in carton.css stay valid:
 *   table-{theme}.webp       1030 x 1074 (the tall plate's ratio), for tall screens
 *   table-wide-{theme}.webp  2000 x 1250 (1.6), for wide screens
 */
async function rooms() {
  const grain = (w: number, h: number, amount: number) => {
    const g = Buffer.alloc(w * h * 4);
    let s = 4242;
    for (let i = 0; i < w * h; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = 128 + (s / 4294967296 - 0.5) * amount;
      g[i * 4] = g[i * 4 + 1] = g[i * 4 + 2] = clamp(v);
      g[i * 4 + 3] = 255;
    }
    return sharp(g, { raw: { width: w, height: h, channels: 4 } }).blur(0.5).png().toBuffer();
  };
  for (const theme of ["christmas", "halloween"]) {
    const file = path.join(SRC, `room-${theme}.png`);
    if (!fs.existsSync(file)) {
      console.log(`room-${theme}.png missing, skipped`);
      continue;
    }
    const { width = 1678, height = 937 } = await sharp(file).metadata();
    for (const [name, ratio, w, h, q] of [
      [`table-${theme}.webp`, 1030 / 1074, 1030, 1074, 82],
      [`table-wide-${theme}.webp`, 1.6, 2000, 1250, 80],
    ] as const) {
      const cw = Math.min(width, Math.round(height * ratio));
      const img = await sharp(file)
        .removeAlpha()
        .extract({ left: Math.round((width - cw) / 2), top: 0, width: cw, height })
        .resize(w, h, { kernel: "lanczos3" })
        .sharpen({ sigma: 0.5 })
        .composite([{ input: await grain(w, h, 14), blend: "overlay" }])
        .png()
        .toBuffer();
      await save(name, await raw(sharp(img)), q);
    }
  }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(path.join(process.cwd(), ".local-shots", "review"), { recursive: true });
  // `npx tsx scripts/prepare-carton.ts rooms` rebuilds only the themed rooms.
  if (process.argv[2] === "rooms") return rooms();
  await table();
  await rooms();
  await boxes();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
