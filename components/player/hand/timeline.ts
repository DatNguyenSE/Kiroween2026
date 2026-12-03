/**
 * Hand_Scare timeline (rituals contract, "Horror direction for the Hand_Scare"). Pure, no DOM.
 * Times are milliseconds at speed 1; `speed` 1.4 (after "Try again") divides every time.
 *
 *   0    to 650   emerge  fingers twitch inside the torn envelope, the hand flips out
 *   650  to 1300  crawl   stop-motion spider gait toward the lens, camera jolts on each snap
 *   1300 to 1550  freeze  it stops dead and snaps its palm toward the viewer, then 100 ms of total
 *                         stillness (reported as phase "leap")
 *   1550 to 1800  leap    straight at the lens, the light dips out mid-flight, palm fills the screen
 *   1800          impact  onImpact; the palm stays flattened on the glass
 *   2200          done    onDone
 *
 * Wave B may move these numbers into `lib/config.ts` (owned by the Spec and server agent).
 */
export const HAND_MS = {
  emergeEnd: 650,
  crawlEnd: 1300,
  freezeEnd: 1550,
  leapEnd: 1800,
  holdMs: 400,
  /** Reduced motion: the still hand fades in over this time, then the impact. */
  reducedFadeMs: 700,
  /** Longest wait for the 3D scene to load and compile before the 2D fallback takes over. */
  readyTimeoutMs: 3000,
} as const;

export type HandPhase = "emerge" | "crawl" | "leap" | "impact";
export type HandKind = "wrong" | "tooEasy";

export interface HandTimes {
  emergeEnd: number;
  crawlEnd: number;
  freezeEnd: number;
  leapEnd: number;
  done: number;
}

export function handTimes(speed: number, reduced = false): HandTimes {
  const s = speed > 0 ? speed : 1;
  if (reduced) {
    const impact = HAND_MS.reducedFadeMs / s;
    return { emergeEnd: impact, crawlEnd: impact, freezeEnd: impact, leapEnd: impact, done: impact + HAND_MS.holdMs / s };
  }
  return {
    emergeEnd: HAND_MS.emergeEnd / s,
    crawlEnd: HAND_MS.crawlEnd / s,
    freezeEnd: HAND_MS.freezeEnd / s,
    leapEnd: HAND_MS.leapEnd / s,
    done: (HAND_MS.leapEnd + HAND_MS.holdMs) / s,
  };
}

/** Phase at `ms` real milliseconds after the start. */
export function phaseAt(ms: number, t: HandTimes): HandPhase {
  if (ms < t.emergeEnd) return "emerge";
  if (ms < t.crawlEnd) return "crawl";
  if (ms < t.leapEnd) return "leap";
  return "impact";
}

/** Timeline position in speed-1 milliseconds, so the animation code uses one set of numbers. */
export function normalizedMs(ms: number, speed: number): number {
  return ms * (speed > 0 ? speed : 1);
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
/** Deterministic noise in [-1, 1] for twitching (value noise over time). */
export function jitter(t: number, seed: number): number {
  const h = (n: number) => {
    const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}
/**
 * Stop-motion time: holds the pose for 60 to 120 ms, then snaps to the present. About one hold in four
 * is replaced by a short fluid burst, so the gait is irregular instead of a steady low frame rate.
 * Pure function of `t` (speed-1 ms), so the same moment always renders the same frame.
 */
const HOLDS: number[] = (() => {
  const out: number[] = [0];
  let t = 0;
  let k = 0;
  while (t < 4000) {
    const r = Math.abs(Math.sin(++k * 78.233) * 43758.5453) % 1;
    t += 60 + r * 60;
    out.push(t);
  }
  return out;
})();
export function stutter(t: number): number {
  if (t <= 0) return t;
  let lo = 0;
  let hi = HOLDS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (HOLDS[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  const fluid = Math.abs(Math.sin(lo * 12.9898) * 43758.5453) % 1 < 0.25;
  return fluid ? t : HOLDS[lo];
}
/**
 * The hard light's brightness multiplier: dips into darkness and back. At most 3 dips start in any one
 * second (photosensitive limit), counting the one light pop at the impact: the dips here are at least
 * 600 ms apart, each about 120 ms long, and any one second holds at most two dips and the impact.
 */
export const LIGHT_DIPS_MS = [380, 1000, 1600] as const;
export function lightDip(t: number): number {
  let m = 1;
  for (const d of LIGHT_DIPS_MS) {
    const x = (t - d) / 120;
    if (x > 0 && x < 1) m = Math.min(m, 1 - 0.93 * Math.sin(x * Math.PI));
  }
  return m;
}
