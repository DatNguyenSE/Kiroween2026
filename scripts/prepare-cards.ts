/**
 * Builds the greeting card faces shown on the table in the carton scene (CartonScene, `.cs-tcard`).
 *
 *   npx tsx scripts/prepare-cards.ts
 *
 * Sources: the team's own card art (made and owned by the team), kept out of Git in
 * .local-shots/user-ref/cards/{noel,halloween}_{front,end}.png. Each face is centre-cropped to exactly 3:4,
 * so the front and the back of a card are the same size when it turns over, and written as WebP to
 * public/photo/card/{christmas,halloween}-{front,back}.webp (450 x 600). The top of each back face is also
 * written as public/photo/card/key-{christmas,halloween}.webp (450 x 340), the key modal's chalkboard.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = path.join(process.cwd(), ".local-shots", "user-ref", "cards");
const OUT = path.join(process.cwd(), "public", "photo", "card");
const W = 450;
const H = 600;
/** Height of the key-modal backdrop cut from the top of each back face (above the Halloween tree). */
const KEY_H = 340;

const FACES: Array<[src: string, out: string]> = [
  ["noel_front.png", "christmas-front.webp"],
  ["noel_end.png", "christmas-back.webp"],
  ["halloween_front.png", "halloween-front.webp"],
  ["halloween_end.png", "halloween-back.webp"],
];

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [src, out] of FACES) {
    const file = path.join(SRC, src);
    if (!fs.existsSync(file)) throw new Error(`Missing ${file}. Copy the team's card art there first.`);
    const meta = await sharp(file).metadata();
    const w = meta.width ?? 0;
    const h = meta.height ?? 0;
    // The largest 3:4 rectangle, centred.
    const cw = Math.min(w, Math.round((h * 3) / 4));
    const ch = Math.min(h, Math.round((cw * 4) / 3));
    const left = Math.floor((w - cw) / 2);
    const top = Math.floor((h - ch) / 2);
    await sharp(file)
      .extract({ left, top, width: cw, height: ch })
      .resize(W, H, { kernel: "lanczos3" })
      .webp({ quality: 90 })
      .toFile(path.join(OUT, out));
    console.log(`${src} ${w}x${h} -> crop ${cw}x${ch} at ${left},${top} -> ${out} ${W}x${H}`);
  }
  // The key modal wears the top of the card's back (the chalk corners: holly and the bauble, or the webs, the
  // moon and the bats), so the lock looks like part of the same card.
  for (const theme of ["christmas", "halloween"]) {
    const out = `key-${theme}.webp`;
    await sharp(path.join(OUT, `${theme}-back.webp`))
      .extract({ left: 0, top: 0, width: W, height: KEY_H })
      .webp({ quality: 90 })
      .toFile(path.join(OUT, out));
    console.log(`${theme}-back.webp -> top ${W}x${KEY_H} -> ${out}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
