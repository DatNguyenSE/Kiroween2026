/**
 * Prepare the cinematic backdrop (Requirement 29, docs/TEMPLATES.md):
 *   npm run backdrop:generate -- [path-to-source.mp4]
 *
 * Re-encodes the team's footage to web-ready H.264 + AAC (keyframes at 0 s and at
 * the intro end), enforces the same audio caps as every other clip through
 * `processClip`, extracts three still frames, and measures loudness and flashes.
 * Exits nonzero when a limit is broken. Writes docs/evidence/backdrop.json.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AUDIO, BACKDROP } from "../lib/config";
import { ffmpeg, ffprobe } from "../lib/media/ffmpeg";
import { maxFlashesPerSecond, parseLuma } from "../lib/media/flash";
import { measureLoudness } from "../lib/media/measure";
import { processClip, targetsFor, violations } from "../lib/media/process";

const root = process.cwd();
const source = process.argv[2] ?? "G:\\Kiroween image\\1128.mp4";
const outDir = path.join(root, "public", "backdrop");
const outVideo = path.join(root, "public", BACKDROP.video);
const stillPath = (key: keyof typeof BACKDROP.stills) => path.join(root, "public", BACKDROP.stills[key]);

async function stillAt(video: string, seconds: number, dest: string): Promise<void> {
  const res = await ffmpeg(["-y", "-i", video, "-ss", seconds.toFixed(3), "-frames:v", "1", "-c:v", "libwebp", "-quality", "82", dest], 60_000);
  if (res.code !== 0 || !fs.existsSync(dest)) throw new Error(`Could not extract a still at ${seconds}s:\n${res.stderr.slice(-400)}`);
}

async function keyframeTimes(video: string): Promise<number[]> {
  const res = await ffprobe(["-v", "error", "-select_streams", "v:0", "-show_entries", "packet=pts_time,flags", "-of", "csv=p=0", video], 30_000);
  return res.stdout
    .split(/\r?\n/)
    .filter((l) => l.includes("K"))
    .map((l) => Number(l.split(",")[0]))
    .filter((n) => Number.isFinite(n));
}

async function main() {
  if (!fs.existsSync(source)) {
    console.error(`Source video not found: ${source}\nUsage: npm run backdrop:generate -- <path-to-video.mp4>`);
    process.exit(2);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wd-backdrop-"));
  const encoded = path.join(tmp, "encoded.mp4");
  try {
    // 1. Web-ready video: 1280 px wide at most, keyframes where playback pauses.
    const enc = await ffmpeg(
      [
        "-y", "-i", source,
        "-vf", "scale='min(1280,iw)':-2,format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-profile:v", "high",
        "-force_key_frames", `0,${BACKDROP.introEndSeconds}`,
        "-c:a", "aac", "-b:a", "160k",
        "-movflags", "+faststart", encoded,
      ],
      300_000,
    );
    if (enc.code !== 0) throw new Error(`Re-encode failed:\n${enc.stderr.slice(-600)}`);

    // 2. Same audio pipeline as every other clip (measure, attenuate, re-measure, silent fallback).
    const result = await processClip(encoded, outVideo, "greeting");
    const durationS = result.probe.durationMs / 1000;
    const after = await measureLoudness(outVideo);
    const problems: string[] = [];
    if (after) problems.push(...violations(after, targetsFor("greeting")));
    if (result.audioSilent) problems.push("audio could not be verified and was removed");

    // 3. Flash estimate from the mean luma of every frame.
    const luma = await ffmpeg(["-i", outVideo, "-an", "-vf", "signalstats,metadata=print:file=-", "-f", "null", "-"], 120_000);
    const fps = 30;
    const flashes = maxFlashesPerSecond(parseLuma(luma.stdout), fps);
    if (flashes > BACKDROP.maxFlashesPerSecond) problems.push(`flashes per second ${flashes} > ${BACKDROP.maxFlashesPerSecond}`);

    // 4. Stills: first frame, the frame the intro pauses on (the first frame at or after
    //    the intro end), and the last frame.
    const keys = await keyframeTimes(outVideo);
    const hasIntroKey = keys.some((k) => Math.abs(k - BACKDROP.introEndSeconds) < 0.05);
    const heldFrameTime = keys.find((k) => k >= BACKDROP.introEndSeconds) ?? BACKDROP.heldSeekSeconds;
    if (heldFrameTime > BACKDROP.heldSeekSeconds || BACKDROP.heldSeekSeconds - heldFrameTime > 0.03) {
      problems.push(`heldSeekSeconds (${BACKDROP.heldSeekSeconds}) does not land on the frame at ${heldFrameTime.toFixed(4)} s`);
    }
    await stillAt(outVideo, 0, stillPath("start"));
    await stillAt(outVideo, heldFrameTime + 0.004, stillPath("held"));
    await stillAt(outVideo, Math.max(0, durationS - 0.05), stillPath("end"));
    const summary = {
      source,
      output: path.relative(root, outVideo),
      durationSeconds: Number(durationS.toFixed(3)),
      introEndSeconds: BACKDROP.introEndSeconds,
      outroSeconds: Number((durationS - BACKDROP.introEndSeconds).toFixed(3)),
      sizeBytes: fs.statSync(outVideo).size,
      width: result.probe.width,
      height: result.probe.height,
      hasAudio: result.hasAudio,
      audioSilent: result.audioSilent,
      audioCaps: { truePeakDbtp: AUDIO.peakCapDbtp, shortTermLufs: AUDIO.shortTermLimitLufs },
      before: result.input,
      after,
      appliedGainDb: Number(result.appliedGainDb.toFixed(2)),
      maxFlashesPerSecond: flashes,
      keyframeAtIntroEnd: hasIntroKey,
      keyframes: keys.map((k) => Number(k.toFixed(3))),
      stills: Object.values(BACKDROP.stills),
      measuredOn: new Date().toISOString().slice(0, 10),
      problems,
    };
    fs.mkdirSync(path.join(root, "docs", "evidence"), { recursive: true });
    fs.writeFileSync(path.join(root, "docs", "evidence", "backdrop.json"), `${JSON.stringify(summary, null, 2)}\n`);
    console.log(JSON.stringify(summary, null, 2));
    if (!hasIntroKey) problems.push("no keyframe at the intro end, so pausing there may not be frame accurate");
    if (problems.length) {
      console.error(`\nFAIL: ${problems.join("; ")}`);
      process.exit(1);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(`Backdrop processing failed: ${(e as Error).message}`);
  process.exit(1);
});
