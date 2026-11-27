import { AUDIO } from "./config";

/**
 * Pair rule (Requirement 13.3): when both clips have sound, the jumpscare's
 * integrated loudness may be at most the greeting's plus the offset. The
 * absolute caps are already baked into each processed file, so this gain is
 * only ever an attenuation (<= 0 dB). The same function feeds the preview and
 * the recipient view, so both play the same signal.
 */
export function scareGainDb(greeting: { hasAudio: boolean; integratedLufs: number | null }, scare: { hasAudio: boolean; integratedLufs: number | null }): number {
  if (!greeting.hasAudio || !scare.hasAudio) return 0;
  if (greeting.integratedLufs === null || scare.integratedLufs === null) return 0;
  const ceiling = greeting.integratedLufs + AUDIO.scareOverGreetingOffsetLu;
  const gain = Math.min(0, ceiling - scare.integratedLufs);
  return Math.round(gain * 10) / 10;
}

export function dbToLinear(db: number): number {
  return 10 ** (db / 20);
}
