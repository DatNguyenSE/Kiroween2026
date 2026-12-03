/**
 * Prepare the gift box photographs (gift box sprint, rituals-contract.md "Gift box sprint" and "Image policy").
 * One real photo from Pexels (Pexels License), recorded in docs/attributions/box.md:
 * a white card box tied with a black satin ribbon, shot from straight above on a white table.
 *
 *   npx tsx scripts/prepare-photos-box.ts
 *
 * Reads the original from PHOTO_SOURCE_DIR (default `.local-shots/photo-src/box`, ignored by Git) and writes
 * WebP files to public/photo/box. Every theme comes from the SAME photo, so all three boxes share one
 * composition and one light. The photo is black and white in practice, so a two-part gradient map recolors
 * it: the light paper tones map onto the theme's paper colors and the dark satin onto the theme's ribbon
 * colors. The real folds, sheen and shadows of the photo stay.
 *
 *   lid-<theme>.webp    the lid seen from above, cropped exactly to the box edges (1146 x 744 source pixels)
 *   ribbon-blood.webp   the ribbon and bow alone (alpha), mapped to wet blood red, same crop as the lid
 *   side-<theme>.webp   plain paper from the lid, for the box and lid side faces
 *   band-<theme>.webp   a straight run of the satin band, turned upright, for the ribbon down the sides
 *   card.webp           a cream card cut from the same photographed card stock (the clean top right of the lid)
 *
 * Themes: christmas (deep green paper, red satin), halloween (black paper, orange satin), congrats (cream
 * paper, gold satin).
 */
import fs from "node:fs";
import path from "node:path";
import sharp, { type Sharp } from "sharp";

const SRC = process.env.PHOTO_SOURCE_DIR ?? path.join(".local-shots", "photo-src", "box");
const OUT = path.join("public", "photo", "box");
const PHOTO = "src-5872188.jpg";
const MAX_BYTES = 300 * 1024;

type RGB = [number, number, number];
interface Palette {
  paper: [RGB, RGB];
  ribbon: [RGB, RGB, RGB];
}
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const THEMES: Record<string, Palette> = {
  christmas: { paper: [hex("#0b2117"), hex("#2c5a40")], ribbon: [hex("#2a0307"), hex("#93121f"), hex("#e86a70")] },
  halloween: { paper: [hex("#09080a"), hex("#2f2a2b")], ribbon: [hex("#3a1302"), hex("#c4560e"), hex("#ffb768")] },
  congrats: { paper: [hex("#a89a7c"), hex("#f7f0e1")], ribbon: [hex("#4a3311"), hex("#c49a45"), hex("#ffe9b0")] },
};
const BLOOD: Palette = { paper: [hex("#000000"), hex("#000000")], ribbon: [hex("#140002"), hex("#6a0008"), hex("#d0363c")] };
const CARD: Palette = { paper: [hex("#cbbd9f"), hex("#fbf6ea")], ribbon: [hex("#cbbd9f"), hex("#cbbd9f"), hex("#cbbd9f")] };

/** The lid's edges in the 2400 x 1600 original. */
const LID = { left: 682, top: 332, width: 1146, height: 744 };

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * Gradient map one gray pixel. `m` is the ribbon weight: satin is dark (below about 0.5), paper is light.
 * Paper tones (0.62 to 0.96) stretch across the paper colors; satin tones (0.06 to 0.55) across the ribbon
 * colors with a curve that keeps the sheen narrow.
 */
function mapPixel(l: number, p: Palette): { rgb: RGB; m: number } {
  const m = 1 - smooth(0.42, 0.6, l);
  const paper = mix(p.paper[0], p.paper[1], Math.pow(clamp((l - 0.62) / 0.34), 1.15));
  const r = clamp((l - 0.06) / 0.5);
  const rib = r < 0.55 ? mix(p.ribbon[0], p.ribbon[1], r / 0.55) : mix(p.ribbon[1], p.ribbon[2], Math.pow((r - 0.55) / 0.45, 1.4));
  return { rgb: mix(paper, rib, m), m };
}

async function gray(region: { left: number; top: number; width: number; height: number }) {
  const { data, info } = await sharp(path.join(SRC, PHOTO)).extract(region).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

async function mapped(region: { left: number; top: number; width: number; height: number }, p: Palette, alpha: "none" | "ribbon") {
  const g = await gray(region);
  const ch = alpha === "none" ? 3 : 4;
  const out = Buffer.alloc(g.w * g.h * ch);
  for (let i = 0; i < g.w * g.h; i++) {
    const { rgb, m } = mapPixel(g.data[i] / 255, p);
    out[i * ch] = Math.round(rgb[0]);
    out[i * ch + 1] = Math.round(rgb[1]);
    out[i * ch + 2] = Math.round(rgb[2]);
    if (ch === 4) out[i * ch + 3] = Math.round(255 * smooth(0.15, 0.85, m));
  }
  return sharp(out, { raw: { width: g.w, height: g.h, channels: ch } });
}

async function write(name: string, img: Sharp, quality = 80) {
  const file = path.join(OUT, name);
  let q = quality;
  for (;;) {
    await img.clone().webp({ quality: q, alphaQuality: 80, effort: 5 }).toFile(file);
    const size = fs.statSync(file).size;
    if (size <= MAX_BYTES || q <= 60) {
      console.log(`${name}  ${(size / 1024).toFixed(0)} KB  q${q}`);
      if (size > MAX_BYTES) throw new Error(`${name} is over ${MAX_BYTES / 1024} KB`);
      return;
    }
    q -= 6;
  }
}

async function main() {
  if (!fs.existsSync(path.join(SRC, PHOTO))) throw new Error(`Missing ${path.join(SRC, PHOTO)}. Download pexels photo 5872188 there first (see docs/attributions/box.md).`);
  fs.mkdirSync(OUT, { recursive: true });
  for (const [theme, p] of Object.entries(THEMES)) {
    await write(`lid-${theme}.webp`, (await mapped(LID, p, "none")).resize(1146, 744));
    // Plain paper for the side faces: the clean strip along the top of the lid, stretched a little.
    await write(`side-${theme}.webp`, (await mapped({ left: 1360, top: 345, width: 440, height: 220 }, p, "none")).resize(640, 320), 76);
    // The straight satin band running off the right edge, turned upright.
    await write(`band-${theme}.webp`, (await mapped({ left: 1520, top: 612, width: 300, height: 150 }, p, "none")).rotate(90).resize(150, 300), 78);
  }
  await write("ribbon-blood.webp", (await mapped(LID, BLOOD, "ribbon")).resize(1146, 744));
  await write("card.webp", (await mapped({ left: 1340, top: 345, width: 470, height: 240 }, CARD, "none")).resize(940, 480).sharpen({ sigma: 0.6 }), 78);
}

main().catch((e) => {
  console.error(`FAIL ${(e as Error).message}`);
  process.exit(1);
});
