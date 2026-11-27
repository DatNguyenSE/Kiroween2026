/**
 * Test fixtures, generated (not committed binaries except where noted):
 *   npm run fixtures:generate
 *
 * fixtures/loud-scare.mp4     deliberately loud: square-wave spike at 0 dBFS (Loud_Fixture, committed)
 * fixtures/long-greeting.mp4  26 s, pushes any pair over 30 s
 * fixtures/short-greeting.webm  5 s VP9/Opus, valid WebM
 * fixtures/silent-greeting.mp4  4 s with no audio track
 * fixtures/not-a-video.mp4    text file with a video extension
 * fixtures/truncated.mp4      valid MP4 cut in half
 * fixtures/hevc.mp4           HEVC is not in the allowed set (generated only if the encoder exists)
 */
import fs from "node:fs";
import path from "node:path";
import { ffmpeg } from "../lib/media/ffmpeg";

const dir = path.join(process.cwd(), "fixtures");

async function make(name: string, args: string[]) {
  const out = path.join(dir, name);
  const r = await ffmpeg(["-y", "-loglevel", "error", ...args, out]);
  if (r.code !== 0) throw new Error(`${name}: ${r.stderr}`);
  console.log("wrote", name, fs.statSync(out).size, "bytes");
}

const video = (d: number, color: string) => ["-f", "lavfi", "-i", `color=c=${color}:s=360x640:r=24:d=${d}`];

async function main() {
  fs.mkdirSync(dir, { recursive: true });
  // 0.6 s of quiet tone, then a full-scale square-wave spike with clipping noise.
  await make("loud-scare.mp4", [
    ...video(3, "0x220000"),
    "-f", "lavfi", "-i", "aevalsrc='if(lt(t,0.6),0.05*sin(2*PI*220*t),0.999*(gt(sin(2*PI*90*t),0)*2-1)*0.7+0.3*(random(0)*2-1))':s=44100:d=3",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest",
  ]);
  await make("long-greeting.mp4", [...video(26, "0x335577"), "-f", "lavfi", "-i", "sine=frequency=330:duration=26", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest"]);
  await make("short-greeting.webm", [...video(5, "0x557733"), "-f", "lavfi", "-i", "sine=frequency=440:duration=5", "-c:v", "libvpx-vp9", "-b:v", "300k", "-c:a", "libopus", "-shortest"]);
  await make("silent-greeting.mp4", [...video(4, "0x775533"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an"]);
  await make("landscape-scare.mp4", ["-f", "lavfi", "-i", "color=c=0x441111:s=640x360:r=24:d=3", "-f", "lavfi", "-i", "sine=frequency=110:duration=3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest"]);
  fs.writeFileSync(path.join(dir, "not-a-video.mp4"), "This is a text file pretending to be a video.\n".repeat(50));
  const full = fs.readFileSync(path.join(dir, "short-greeting.webm"));
  await make("whole-for-truncate.mp4", [...video(4, "0x111155"), "-f", "lavfi", "-i", "sine=frequency=500:duration=4", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest"]);
  const mp4 = fs.readFileSync(path.join(dir, "whole-for-truncate.mp4"));
  // Keep the header (moov is at the end without faststart), drop most media data.
  fs.writeFileSync(path.join(dir, "truncated.mp4"), mp4.subarray(0, Math.floor(mp4.length * 0.5)));
  fs.rmSync(path.join(dir, "whole-for-truncate.mp4"));
  void full;
  try {
    await make("hevc.mp4", [...video(2, "0x113311"), "-c:v", "libx265", "-pix_fmt", "yuv420p", "-tag:v", "hvc1"]);
  } catch {
    console.log("skipped hevc.mp4 (libx265 not available)");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
