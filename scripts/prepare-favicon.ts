/**
 * Builds the site icons from the team's ghost-with-a-letter drawing (AI-assisted, see docs/ATTRIBUTIONS.md).
 *
 *   npx tsx scripts/prepare-favicon.ts
 *
 * Source: .local-shots/user-ref/favicon-src.png (1254 x 1254, transparent). Output, read by Next.js by name:
 *   app/favicon.ico     16, 32 and 48 px PNG frames
 *   app/icon.png        512 px, transparent
 *   app/apple-icon.png  180 px on white (iOS draws no transparency)
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = path.join(process.cwd(), ".local-shots", "user-ref", "favicon-src.png");
const APP = path.join(process.cwd(), "app");

async function square(size: number, pad: number, background?: string) {
  const trimmed = await sharp(SRC).trim({ threshold: 1 }).png().toBuffer();
  const inner = Math.round(size * (1 - pad * 2));
  const art = await sharp(trimmed).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: art, gravity: "center" }])
    .png({ palette: true, compressionLevel: 9 })
    .toBuffer();
}

/** An ICO file whose frames are PNG images (supported by every current browser). */
function ico(frames: { size: number; png: Buffer }[]) {
  const head = Buffer.alloc(6 + frames.length * 16);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(frames.length, 4);
  let offset = head.length;
  frames.forEach((f, i) => {
    const o = 6 + i * 16;
    head.writeUInt8(f.size >= 256 ? 0 : f.size, o);
    head.writeUInt8(f.size >= 256 ? 0 : f.size, o + 1);
    head.writeUInt8(0, o + 2);
    head.writeUInt8(0, o + 3);
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(f.png.length, o + 8);
    head.writeUInt32LE(offset, o + 12);
    offset += f.png.length;
  });
  return Buffer.concat([head, ...frames.map((f) => f.png)]);
}

async function main() {
  if (!fs.existsSync(SRC)) throw new Error(`Missing ${SRC}. Put the icon drawing there and run again.`);
  const frames = [];
  for (const size of [16, 32, 48]) frames.push({ size, png: await square(size, 0.02) });
  fs.writeFileSync(path.join(APP, "favicon.ico"), ico(frames));
  fs.writeFileSync(path.join(APP, "icon.png"), await square(512, 0.04));
  fs.writeFileSync(path.join(APP, "apple-icon.png"), await square(180, 0.1, "#ffffff"));
  for (const f of ["favicon.ico", "icon.png", "apple-icon.png"]) console.log(f, (fs.statSync(path.join(APP, f)).size / 1024).toFixed(1), "KB");
}
main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
