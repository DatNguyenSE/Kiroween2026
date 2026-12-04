/**
 * Phone crops of the landing hero scene (team decision 2026-12-04).
 *
 *   npx tsx scripts/crop-garden-mobile.ts
 *
 * Reads public/mood/scene/garden-{wish,dread}.webp (2000 x 1000) and keeps only the right part: the fence, the
 * mailbox, the gate, the pumpkins and the tree. Writes garden-{wish,dread}-mobile.webp (960 x 800). Both moods use
 * the same crop, so the Wish and Dread scenes still line up. Spawns ffmpeg without a shell.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import ffmpegPath from "ffmpeg-static";

if (!ffmpegPath) {
  console.error("ffmpeg-static has no binary for this platform. Reinstall dependencies with npm ci.");
  process.exit(1);
}

const dir = path.join(process.cwd(), "public", "mood", "scene");
let failed = 0;
for (const mood of ["wish", "dread"]) {
  const src = path.join(dir, `garden-${mood}.webp`);
  const dest = path.join(dir, `garden-${mood}-mobile.webp`);
  if (!fs.existsSync(src)) {
    console.error(`FAIL garden-${mood}-mobile.webp: ${src} not found. Run scripts/prepare-mood-assets.ts first.`);
    failed++;
    continue;
  }
  const r = spawnSync(
    ffmpegPath,
    ["-v", "error", "-y", "-i", src, "-vf", "crop=1200:1000:800:0,scale=960:800", "-frames:v", "1", "-c:v", "libwebp", "-quality", "86", dest],
    { encoding: "utf8" },
  );
  if (r.status !== 0) {
    console.error(`FAIL garden-${mood}-mobile.webp: ffmpeg could not crop. ${r.stderr.trim()}`);
    failed++;
    continue;
  }
  console.log(`OK   garden-${mood}-mobile.webp  (${Math.round(fs.statSync(dest).size / 1024)} KB)`);
}
process.exit(failed ? 1 : 0);
