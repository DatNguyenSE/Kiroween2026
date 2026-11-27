import { ffmpeg } from "./ffmpeg";

export interface LoudnessMeasurement {
  /** EBU R128 integrated loudness (LUFS). */
  integratedLufs: number;
  /** True peak (dBTP), 4x oversampled by ffmpeg's ebur128 filter. */
  truePeakDbtp: number;
  /** Max short-term (3 s window) loudness (LUFS). */
  shortTermMaxLufs: number;
  /** Max momentary (400 ms window) loudness (LUFS). Catches brief spikes. */
  momentaryMaxLufs: number;
}

const NEG_INF = -120;

/** Parse the stderr of `ffmpeg -af ebur128=peak=true:framelog=info`. */
export function parseEbur128(stderr: string): LoudnessMeasurement | null {
  let sMax = NEG_INF;
  let mMax = NEG_INF;
  let frames = 0;
  const frameRe = /M:\s*(-?[\d.]+|-inf|nan)\s+S:\s*(-?[\d.]+|-inf|nan)/g;
  for (const m of stderr.matchAll(frameRe)) {
    frames += 1;
    const mv = Number(m[1]);
    const sv = Number(m[2]);
    if (Number.isFinite(mv)) mMax = Math.max(mMax, mv);
    if (Number.isFinite(sv)) sMax = Math.max(sMax, sv);
  }
  const summary = stderr.slice(stderr.lastIndexOf("Summary:"));
  if (!summary.startsWith("Summary:") || frames === 0) return null;
  const i = /I:\s*(-?[\d.]+|-inf)\s*LUFS/.exec(summary);
  const p = /Peak:\s*(-?[\d.]+|-inf)\s*dB/.exec(summary);
  if (!i || !p) return null;
  const toNum = (s: string) => (s === "-inf" ? NEG_INF : Number(s));
  const integratedLufs = toNum(i[1]);
  const truePeakDbtp = toNum(p[1]);
  if (!Number.isFinite(integratedLufs) || !Number.isFinite(truePeakDbtp)) return null;
  return { integratedLufs, truePeakDbtp, shortTermMaxLufs: sMax, momentaryMaxLufs: mMax };
}

/**
 * Measure the first audio stream. The input is padded with 3 s of silence so
 * clips shorter than the short-term window still report a short-term value.
 * Returns null when the measurement cannot be completed.
 */
export async function measureLoudness(filePath: string): Promise<LoudnessMeasurement | null> {
  try {
    const res = await ffmpeg(
      ["-nostats", "-i", filePath, "-map", "0:a:0", "-af", "apad=pad_dur=3,ebur128=peak=true:framelog=info", "-f", "null", "-"],
      120_000,
    );
    if (res.code !== 0) return null;
    return parseEbur128(res.stderr);
  } catch {
    return null;
  }
}
