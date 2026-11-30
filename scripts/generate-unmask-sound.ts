/**
 * Build the Unmask_Sound (Requirement 30.5, 30.12): npx tsx scripts/generate-unmask-sound.ts
 *
 * Original, synthesized with FFmpeg, no third-party audio. Timed to the landing choreography in
 * components/landing/Landing.tsx (SPIDER in lib/config.ts):
 *   0.00 s  the thread snaps (short bright crack)
 *   0.15 s  silence ends; wind rises and falls
 *   0.55 s  the spider lands (low thud)
 *   0.55 s+ a low, slowly beating drone under the colour wash
 * No laughter. Measured after encoding; exits nonzero when a limit from lib/config.ts AUDIO is broken.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import ffmpegPath from "ffmpeg-static";
import { AUDIO, SPIDER } from "../lib/config";
import { measureLoudness } from "../lib/media/measure";

const out = path.join(process.cwd(), "public", SPIDER.sound.replace(/^\//, ""));
const D = 2.9;

const graph = [
  // Snap: 45 ms of white noise, high-passed, very fast decay.
  `anoisesrc=d=0.05:c=white:a=0.9:r=48000,highpass=f=3000,afade=t=out:st=0.004:d=0.045:curve=exp,apad=whole_dur=${D}[snap]`,
  // Wind: brown noise through a moving band, swelling in and dying out.
  `anoisesrc=d=2.7:c=brown:a=0.8:r=48000,bandpass=f=520:width_type=o:w=1.4,tremolo=f=0.7:d=0.35,afade=t=in:st=0:d=0.9:curve=qsin,afade=t=out:st=1.4:d=1.3:curve=qsin,adelay=150|150,apad=whole_dur=${D}[wind]`,
  // Thud: 52 Hz sine with a short noise knock, exponential decay.
  `sine=f=52:d=0.5:r=48000,volume=1.4,afade=t=out:st=0.02:d=0.48:curve=exp,adelay=550|550,apad=whole_dur=${D}[thud]`,
  `anoisesrc=d=0.08:c=pink:a=0.7:r=48000,lowpass=f=700,afade=t=out:st=0:d=0.08:curve=exp,adelay=550|550,apad=whole_dur=${D}[knock]`,
  // Drone: two close low tones beat slowly under the wash.
  `sine=f=41:d=2.3:r=48000[d1];sine=f=43.5:d=2.3:r=48000[d2];[d1][d2]amix=inputs=2:normalize=0,volume=0.35,afade=t=in:st=0:d=0.6,afade=t=out:st=1.3:d=1.0,adelay=600|600,apad=whole_dur=${D}[drone]`,
  `[snap][wind][thud][knock][drone]amix=inputs=5:normalize=0,atrim=0:${D},alimiter=limit=0.6:attack=1:release=60,loudnorm=I=-24:TP=-4:LRA=11,aresample=48000,aformat=channel_layouts=stereo[out]`,
].join(";");

if (!ffmpegPath) {
  console.error("ffmpeg-static has no binary for this platform. Reinstall dependencies with npm ci.");
  process.exit(1);
}
fs.mkdirSync(path.dirname(out), { recursive: true });
const r = spawnSync(ffmpegPath, ["-v", "error", "-y", "-filter_complex", graph, "-map", "[out]", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out], { encoding: "utf8" });
if (r.status !== 0) {
  console.error(`Could not build the sound: ${r.stderr.trim()}`);
  process.exit(1);
}

void (async () => {
  const m = await measureLoudness(out);
  if (!m) {
    console.error("Could not measure the sound. Check that ffmpeg-static installed correctly.");
    process.exit(1);
  }
  const problems: string[] = [];
  if (m.truePeakDbtp > AUDIO.peakCapDbtp) problems.push(`true peak ${m.truePeakDbtp} dBTP > ${AUDIO.peakCapDbtp}`);
  if (m.shortTermMaxLufs > AUDIO.shortTermLimitLufs) problems.push(`short-term max ${m.shortTermMaxLufs} LUFS > ${AUDIO.shortTermLimitLufs}`);
  console.log(`${path.relative(process.cwd(), out)}: ${D} s, integrated ${m.integratedLufs} LUFS, true peak ${m.truePeakDbtp} dBTP, short-term max ${m.shortTermMaxLufs} LUFS`);
  if (problems.length) {
    console.error(`FAIL ${problems.join("; ")}`);
    process.exit(1);
  }
})();
