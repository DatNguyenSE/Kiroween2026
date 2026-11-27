import fs from "node:fs/promises";
import { AUDIO } from "../config";
import { ffmpeg } from "./ffmpeg";
import { measureLoudness, type LoudnessMeasurement } from "./measure";
import { assertDecodable, MediaRejection, probeMedia, type ProbeResult } from "./probe";

export type ClipSlot = "greeting" | "scare";

export interface AudioTargets {
  peakCapDbtp: number;
  shortTermLimitLufs: number;
  momentaryLimitLufs: number | null;
}

export function targetsFor(slot: ClipSlot): AudioTargets {
  return {
    peakCapDbtp: AUDIO.peakCapDbtp,
    shortTermLimitLufs: AUDIO.shortTermLimitLufs,
    momentaryLimitLufs: slot === "scare" ? AUDIO.scareMomentaryLimitLufs : null,
  };
}

/** Gain (dB, <= 0) that brings every measured value under its limit. */
export function requiredGainDb(m: LoudnessMeasurement, t: AudioTargets, margin: number = AUDIO.marginDb): number {
  const reductions = [
    t.peakCapDbtp - margin - m.truePeakDbtp,
    t.shortTermLimitLufs - margin - m.shortTermMaxLufs,
    t.momentaryLimitLufs === null ? Infinity : t.momentaryLimitLufs - margin - m.momentaryMaxLufs,
  ];
  return Math.min(0, ...reductions);
}

/** Which limits a measurement breaks. Empty means compliant. */
export function violations(m: LoudnessMeasurement, t: AudioTargets): string[] {
  const out: string[] = [];
  if (m.truePeakDbtp > t.peakCapDbtp) out.push(`true peak ${m.truePeakDbtp} dBTP > ${t.peakCapDbtp}`);
  if (m.shortTermMaxLufs > t.shortTermLimitLufs) out.push(`short-term ${m.shortTermMaxLufs} LUFS > ${t.shortTermLimitLufs}`);
  if (t.momentaryLimitLufs !== null && m.momentaryMaxLufs > t.momentaryLimitLufs) out.push(`momentary ${m.momentaryMaxLufs} LUFS > ${t.momentaryLimitLufs}`);
  return out;
}

export interface ProcessResult {
  probe: ProbeResult;
  outputContainer: "mp4";
  hasAudio: boolean;
  /** True when audio existed but could not be verified, so it was removed. */
  audioSilent: boolean;
  input: LoudnessMeasurement | null;
  output: LoudnessMeasurement | null;
  appliedGainDb: number;
  attempts: number;
  notes: string[];
}

/**
 * Every processed clip is MP4 (H.264 + AAC), the one pair that plays in
 * Safari/iOS, Chrome, Edge and Firefox. H.264 input keeps its video track
 * untouched; WebM (VP8/VP9) input is re-encoded once.
 */
const OUTPUT_ARGS = ["-movflags", "+faststart", "-f", "mp4"];
const AUDIO_ARGS = ["-c:a", "aac", "-b:a", "160k"];

function videoArgs(input: "mp4" | "webm"): string[] {
  return input === "mp4"
    ? ["-c:v", "copy"]
    : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-profile:v", "high"];
}

async function writeSilent(input: string, output: string, container: "mp4" | "webm"): Promise<void> {
  const res = await ffmpeg(["-y", "-i", input, "-map", "0:v:0", ...videoArgs(container), "-an", ...OUTPUT_ARGS, output], 240_000);
  if (res.code !== 0) throw new MediaRejection("malformed", "We could not prepare this video for playback. Re-export it and try again.");
}

async function writeWithGain(input: string, output: string, container: "mp4" | "webm", gainDb: number, t: AudioTargets): Promise<boolean> {
  // alimiter works on sample peaks, so its ceiling sits 1 dB under the true-peak cap.
  const limit = Math.max(0.0625, Math.min(1, 10 ** ((t.peakCapDbtp - 1) / 20)));
  const af = `volume=${gainDb.toFixed(2)}dB,alimiter=limit=${limit.toFixed(4)}:attack=5:release=50:level=false`;
  const res = await ffmpeg([
    "-y", "-i", input, "-map", "0:v:0", "-map", "0:a:0", ...videoArgs(container), "-af", af, ...AUDIO_ARGS, ...OUTPUT_ARGS, output,
  ], 240_000);
  return res.code === 0;
}

/**
 * Media pipeline core, shared by the upload route, the local script and the
 * template check (Requirement 12, 13, 14). Validates the clip, enforces the
 * audio limits, re-measures the output, and falls back to silence whenever
 * the limits cannot be verified (Requirement 13.5).
 */
export async function processClip(inputPath: string, outputPath: string, slot: ClipSlot): Promise<ProcessResult> {
  const result = await processClipInner(inputPath, outputPath, slot);
  // Durations used for the 30 s budget come from the file that will actually play.
  const outStat = await fs.stat(outputPath);
  const outProbe = await probeMedia(outputPath, outStat.size);
  result.probe = { ...result.probe, durationMs: Math.max(outProbe.durationMs, result.probe.durationMs), sizeBytes: outStat.size };
  return result;
}

async function processClipInner(inputPath: string, outputPath: string, slot: ClipSlot): Promise<ProcessResult> {
  const stat = await fs.stat(inputPath);
  const probe = await probeMedia(inputPath, stat.size);
  await assertDecodable(inputPath);
  const container = probe.container;
  const outputContainer = "mp4" as const;
  const t = targetsFor(slot);
  const notes: string[] = [];

  if (!probe.audioCodec) {
    await writeSilent(inputPath, outputPath, container);
    return { probe, outputContainer, hasAudio: false, audioSilent: false, input: null, output: null, appliedGainDb: 0, attempts: 0, notes: ["no audio track"] };
  }

  const input = await measureLoudness(inputPath);
  if (!input) {
    await writeSilent(inputPath, outputPath, container);
    return { probe, outputContainer, hasAudio: false, audioSilent: true, input: null, output: null, appliedGainDb: 0, attempts: 0, notes: ["loudness could not be measured: audio removed"] };
  }
  if (input.integratedLufs <= AUDIO.silenceThresholdLufs && input.truePeakDbtp <= -40) {
    await writeSilent(inputPath, outputPath, container);
    return { probe, outputContainer, hasAudio: false, audioSilent: false, input, output: null, appliedGainDb: 0, attempts: 0, notes: ["audio track is silent"] };
  }

  let gain = requiredGainDb(input, t);
  let attempts = 0;
  let output: LoudnessMeasurement | null = null;
  while (attempts < 4) {
    attempts += 1;
    const ok = await writeWithGain(inputPath, outputPath, container, gain, t);
    output = ok ? await measureLoudness(outputPath) : null;
    if (!output) break;
    const broken = violations(output, t);
    if (broken.length === 0) {
      return { probe, outputContainer, hasAudio: true, audioSilent: false, input, output, appliedGainDb: gain, attempts, notes };
    }
    notes.push(`attempt ${attempts}: ${broken.join(", ")}`);
    gain += requiredGainDb(output, t) - AUDIO.marginDb;
  }
  notes.push("audio limits could not be verified: audio removed");
  await writeSilent(inputPath, outputPath, container);
  return { probe, outputContainer, hasAudio: false, audioSilent: true, input, output: null, appliedGainDb: gain, attempts, notes };
}
