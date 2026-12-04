"use client";

/**
 * The palm slam that ends the Hand_Scare (spirit board sprint, rituals-contract.md).
 *
 *   <ImpactOverlay kind="wrong" | "tooEasy" recipientName ghostText reduced onTryAgain onRead />
 *
 * Mount it at the moment of impact. It portals to `document.body` as a fixed full-viewport layer
 * (z-index 1001, above the HandScare at 1000) and runs three phases, exposed as `data-phase`:
 *   impact  (0 to IMPACT_MS): see-through, so the frozen 3D palm under it stays visible. The glass cracks
 *           outward from the palm in 250 ms (a spider-web core and a few long cracks; a real cracked-glass
 *           photo revealed by a growing circle, plus SVG cracks drawn outward), a bloody handprint slams
 *           on and smears down with drips, a red vignette closes in, and the page shakes (a decaying
 *           transform on `document.documentElement` for about 600 ms, restored exactly afterwards).
 *   black   (IMPACT_MS to +BLACK_MS): a cut to black.
 *   message (then, untimed): blood text "Wrong, {name}." or "Did you really think it would be that
 *           easy, {name}?", the Ghost_Text below, then "Try again" (`scare-retry`, wrong only) and
 *           "Read the letter" (`scare-read`), or, when `onward` is given for tooEasy, one link in its place
 *           (`scare-onward`). The first button takes focus.
 * One light pop at the impact, no other flashes (at most 3 per second). Reduced motion: no shake, no
 * smear or drips, every change is an opacity fade. The overlay plays no sound; the Player plays "slam"
 * and "scream" at impact.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import "./impact.css";

export type ImpactKind = "wrong" | "tooEasy";
export type ImpactPhase = "impact" | "black" | "message";

export interface ImpactOverlayProps {
  kind: ImpactKind;
  recipientName: string;
  ghostText: string;
  reduced: boolean;
  /** Hide "Read the letter" (the wooden box: a wrong answer offers only "Try again"). Ignored for tooEasy. */
  hideRead?: boolean;
  onTryAgain: () => void;
  onRead: () => void;
  /** Creator preview only: closes the preview from inside the overlay. */
  onClosePreview?: () => void;
  /** tooEasy in the carton flow: one link (for example "Prank someone else") in place of "Read the letter". */
  onward?: { label: string; href: string };
}

/** How long the cracked glass and the smearing print hold before the cut to black. */
export const IMPACT_MS = 1500;
/** How long the screen stays black before the message. */
export const BLACK_MS = 450;
const SHAKE_MS = 620;

/** The name as it reads inside the line: a leading "the " is dropped ("the Kiroween judges" reads "Kiroween judges"). */
export function lineName(recipientName: string): string {
  return recipientName.trim().replace(/^the\s+/i, "").trim();
}

export function impactLine(kind: ImpactKind, recipientName: string): string {
  const name = lineName(recipientName);
  if (kind === "wrong") return name ? `Wrong, ${name}.` : "Wrong.";
  return name ? `Did you really think it would be that easy, ${name}?` : "Did you really think it would be that easy?";
}

/**
 * The drawn cracks, in a -50..50 box (sliced to the viewport) centered on the palm. A dense spider-web core
 * (many short rays joined by broken ring segments) and a few long cracks that run off the edges. Deterministic.
 */
function crackPaths(): { rays: string[]; long: string[]; rings: string[] } {
  let seed = 1337;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pt = (a: number, r: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
  const jagged = (a0: number, r0: number, reach: number, step: number, wander: number) => {
    let a = a0;
    let r = r0;
    let d = `M${pt(a, r)}`;
    while (r < reach) {
      r += step * (0.5 + rnd());
      a += (rnd() - 0.5) * wander;
      d += ` L${pt(a, r)}`;
    }
    return d;
  };
  const n = 18;
  const angles = Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.25);
  const rays = angles.map((a) => jagged(a, 0.6 + rnd() * 0.8, 9 + rnd() * 14, 1.6, 0.35));
  const long = [0.35, 1.45, 2.3, 3.4, 4.4, 5.5].map((a) => jagged(a + (rnd() - 0.5) * 0.3, 4 + rnd() * 3, 125, 6, 0.28));
  const rings: string[] = [];
  for (const base of [2.2, 3.8, 5.8, 8.2, 11.5]) {
    for (let i = 0; i < n; i++) {
      // Broken web: about a third of the segments are missing, more of them further out.
      if (rnd() < 0.2 + base * 0.03) continue;
      const a1 = angles[i];
      const a2 = angles[(i + 1) % n] + (i + 1 === n ? Math.PI * 2 : 0);
      const mid = (a1 + a2) / 2;
      const r1 = base + (rnd() - 0.5) * base * 0.25;
      const r2 = base + (rnd() - 0.5) * base * 0.25;
      const rm = (r1 + r2) / 2 - base * 0.08 * rnd();
      rings.push(`M${pt(a1, r1)} L${pt(mid, rm)} L${pt(a2, r2)}`);
    }
  }
  return { rays, long, rings };
}
const CRACKS = crackPaths();

const noopSubscribe = () => () => {};

/*
 * The handprint, in the hand SVG's user space (viewBox 0 -20 400 900; the screen center, where the palm hit,
 * is y = 280). Palm centered near (212, 304), four tapered fingers with round tips, a thumb, and a heel.
 */
const f2 = (n: number) => n.toFixed(1);
/** How far the print drags down while it smears, in user units. */
const SLIDE = 100;

/** Fingers as [base x, base y, angle in degrees, length, base width]. */
const FINGERS: [number, number, number, number, number][] = [
  [148, 240, -11, 146, 40],
  [194, 230, -3, 168, 43],
  [242, 234, 5, 156, 41],
  [286, 250, 16, 116, 33],
];
const THUMB: [number, number, number, number, number] = [136, 334, -54, 116, 44];

/** One finger in local space (base at 0 0, pointing up): tapers a little and ends in a round tip. */
function fingerPath(len: number, w: number): string {
  const b = w / 2;
  const t = w * 0.41;
  const yt = -(len - t);
  return (
    `M${f2(-b)} 6 C${f2(-b * 1.04)} ${f2(-len * 0.4)}, ${f2(-t * 1.08)} ${f2(-len * 0.78)}, ${f2(-t)} ${f2(yt)} ` +
    `A${f2(t)} ${f2(t)} 0 0 1 ${f2(t)} ${f2(yt)} C${f2(t * 1.08)} ${f2(-len * 0.78)}, ${f2(b * 1.04)} ${f2(-len * 0.4)}, ${f2(b)} 6 Z`
  );
}
function tipOf([x, y, a, len, w]: [number, number, number, number, number]) {
  const r = (a * Math.PI) / 180;
  return { x: x + Math.sin(r) * (len - w * 0.4), y: y - Math.cos(r) * (len - w * 0.4), w };
}

/** Deterministic noise for the smear edges, the drips and the splatter. */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A smear streak dragged straight down from (cx, y0) to y1: narrow rounded start, uneven edges. */
function streakPath(cx: number, y0: number, y1: number, w: number, seed: number): string {
  const rnd = rng(seed);
  const steps = 7;
  const left: string[] = [];
  const right: string[] = [];
  for (let k = 0; k <= steps; k++) {
    const y = y0 + ((y1 - y0) * k) / steps;
    const half = (w / 2) * (0.55 + 0.45 * Math.min(1, k / 2)) * (0.85 + rnd() * 0.3);
    const drift = (rnd() - 0.5) * w * 0.12;
    left.push(`${f2(cx - half + drift)} ${f2(y)}`);
    right.push(`${f2(cx + half + drift)} ${f2(y)}`);
  }
  return `M${left[0]} Q${f2(cx)} ${f2(y0 - w * 0.35)} ${right[0]} L${right.slice(1).join(" L")} L${left.slice(1).reverse().join(" L")} Z`;
}
const STREAKS = [...FINGERS, THUMB].map((f, i) => {
  const t = tipOf(f);
  return streakPath(t.x, t.y, t.y + SLIDE + 60, t.w * 0.78, 101 + i * 7);
});
const STREAK_TOP = Math.min(...[...FINGERS, THUMB].map((f) => tipOf(f).y)) - 30;

/** A tapered drip with a heavy round bead at the end, hanging from (x, y). */
function dripPath(x: number, y: number, w: number, len: number): string {
  // Wide where it leaves the print, a thin neck, then a heavy bead: a real drip, never a straight bar.
  const h = w / 2;
  const n = w * 0.16;
  const b = w * 0.34;
  const end = y + len - b;
  return (
    `M${f2(x - h)} ${f2(y)} C${f2(x - h * 0.4)} ${f2(y + len * 0.12)}, ${f2(x - n)} ${f2(y + len * 0.3)}, ${f2(x - n)} ${f2(end - b * 1.8)} ` +
    `C${f2(x - n)} ${f2(end - b * 0.9)}, ${f2(x - b)} ${f2(end - b * 0.7)}, ${f2(x - b)} ${f2(end)} ` +
    `A${f2(b)} ${f2(b)} 0 1 0 ${f2(x + b)} ${f2(end)} ` +
    `C${f2(x + b)} ${f2(end - b * 0.7)}, ${f2(x + n)} ${f2(end - b * 0.9)}, ${f2(x + n)} ${f2(end - b * 1.8)} ` +
    `C${f2(x + n)} ${f2(y + len * 0.3)}, ${f2(x + h * 0.4)} ${f2(y + len * 0.12)}, ${f2(x + h)} ${f2(y)} Z`
  );
}
/** Drips hanging from the heel and the edge of the palm, uneven in width, length and start. */
const DRIPS = [
  { c: "d1", d: dripPath(150, 360, 30, 150) },
  { c: "d2", d: dripPath(184, 380, 42, 250) },
  { c: "d3", d: dripPath(210, 384, 22, 96) },
  { c: "d4", d: dripPath(242, 382, 36, 200) },
  { c: "d5", d: dripPath(276, 368, 26, 120) },
  { c: "d3", d: dripPath(299, 330, 20, 82) },
  { c: "d5", d: dripPath(124, 320, 18, 64) },
];
/** Drips running off the message letters: [class, left, height, width in the 20-wide drip box]. */
const LINE_DRIPS = [
  { c: "d1", left: "22%", h: "0.75em", w: 24 },
  { c: "d2", left: "37%", h: "1.15em", w: 28 },
  { c: "d3", left: "49%", h: "0.45em", w: 20 },
  { c: "d4", left: "63%", h: "0.95em", w: 26 },
  { c: "d5", left: "77%", h: "0.6em", w: 22 },
];
/** Splatter thrown off by the slap: droplets around the print, a few with a short tail away from the palm. */
const SPLAT = (() => {
  const rnd = rng(4242);
  return Array.from({ length: 22 }, () => {
    const a = rnd() * Math.PI * 2;
    const r = 150 + rnd() * 120;
    const s = 1.6 + Math.pow(rnd(), 2) * 6;
    return { x: 212 + Math.cos(a) * r, y: 270 + Math.sin(a) * r * 1.05, rx: s * (1 + rnd() * 0.5), ry: s, rot: (a * 180) / Math.PI };
  });
})();

function HandShape({ creases }: { creases: boolean }) {
  return (
    <>
      {/* Palm: thenar mound at lower left, hypothenar at right, a slight notch in the heel. */}
      <path d="M126 236 C 110 282, 106 342, 128 378 C 146 404, 186 410, 206 398 C 224 410, 272 404, 292 374 C 312 338, 310 282, 298 238 C 254 218, 172 216, 126 236 Z" />
      {FINGERS.map(([x, y, a, len, w], f) => (
        <path key={f} d={fingerPath(len, w)} transform={`translate(${x} ${y}) rotate(${a})`} />
      ))}
      <path d={fingerPath(THUMB[3], THUMB[4])} transform={`translate(${THUMB[0]} ${THUMB[1]}) rotate(${THUMB[2]})`} />
      {creases ? (
        <g fill="none" stroke="#000" strokeLinecap="round">
          {/* Finger joints: thin gaps where the skin folds, so the fingers read as fingers, not paws. */}
          {FINGERS.map(([x, y, a, len, w], f) => (
            <g key={f} transform={`translate(${x} ${y}) rotate(${a})`} strokeWidth="3.2" opacity="0.85">
              <path d={`M${f2(-w * 0.46)} ${f2(-len * 0.44)} Q0 ${f2(-len * 0.44 - 4)} ${f2(w * 0.46)} ${f2(-len * 0.44)}`} />
              <path d={`M${f2(-w * 0.42)} ${f2(-len * 0.72)} Q0 ${f2(-len * 0.72 - 3)} ${f2(w * 0.42)} ${f2(-len * 0.72)}`} />
            </g>
          ))}
          {/* Palm lines. */}
          <path d="M140 262 C 186 250, 250 252, 298 268 M130 312 C 170 290, 214 292, 252 312 M178 260 C 156 316, 160 362, 190 398" strokeWidth="4" opacity="0.7" />
        </g>
      ) : null}
    </>
  );
}

export function ImpactOverlay({ kind, recipientName, ghostText, reduced, hideRead = false, onTryAgain, onRead, onClosePreview, onward }: ImpactOverlayProps) {
  // True only in the browser, so the portal never renders on the server.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [phase, setPhase] = useState<ImpactPhase>("impact");
  const rootRef = useRef<HTMLDivElement>(null);
  const firstBtn = useRef<HTMLButtonElement & HTMLAnchorElement>(null);
  const uid = `imp${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  // Phase timers.
  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase("black"), IMPACT_MS);
    const t2 = window.setTimeout(() => setPhase("message"), IMPACT_MS + BLACK_MS);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  // The shake: a decaying jolt of the whole page, restored to the exact previous inline style.
  useLayoutEffect(() => {
    if (!mounted || reduced) return;
    const html = document.documentElement;
    const root = rootRef.current;
    const prev = { transform: html.style.transform, transformOrigin: html.style.transformOrigin, willChange: html.style.willChange };
    const prevTop = root?.style.top ?? "";
    // A transformed <html> makes fixed children scroll with the document; pin the overlay to the view.
    if (root) root.style.top = `${window.scrollY}px`;
    html.style.transformOrigin = "50% 50%";
    html.style.willChange = "transform";
    const t0 = performance.now();
    let raf = 0;
    const restore = () => {
      html.style.transform = prev.transform;
      html.style.transformOrigin = prev.transformOrigin;
      html.style.willChange = prev.willChange;
      if (root) root.style.top = prevTop;
    };
    const tick = (now: number) => {
      const t = (now - t0) / SHAKE_MS;
      if (t >= 1) {
        restore();
        return;
      }
      const k = Math.pow(1 - t, 2.2);
      const w = now / 1000;
      const x = (Math.sin(w * 97) + 0.6 * Math.sin(w * 171 + 1.3)) * 22 * k;
      const y = (Math.cos(w * 83) + 0.5 * Math.sin(w * 143 + 0.4)) * 16 * k;
      const r = Math.sin(w * 61) * 1.6 * k;
      const s = 1 + 0.035 * k;
      html.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${r.toFixed(2)}deg) scale(${s.toFixed(3)})`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      restore();
    };
  }, [mounted, reduced]);

  useEffect(() => {
    if (phase === "message") firstBtn.current?.focus();
  }, [phase]);

  if (!mounted) return null;

  const line = impactLine(kind, recipientName);
  const showRetry = kind === "wrong";
  const onKeyDown = (e: React.KeyboardEvent) => {
    // Keep Tab inside the two buttons while the message is up.
    if (e.key !== "Tab" || phase !== "message") return;
    const btns = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>(".impact-actions button") ?? []);
    if (btns.length === 0) return;
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    btns[(i + (e.shiftKey ? btns.length - 1 : 1) + btns.length) % btns.length]?.focus();
  };

  return createPortal(
    <div
      ref={rootRef}
      className={`impact-overlay${reduced ? " impact-reduced" : ""}`}
      data-testid="impact-overlay"
      data-phase={phase}
      data-kind={kind}
      onKeyDown={onKeyDown}
    >
      {phase === "impact" ? (
        <div className="impact-scene" aria-hidden="true">
          <div className="impact-pop" />
          <div className="impact-glass" />
          <svg className="impact-cracks" viewBox="-50 -50 100 100" preserveAspectRatio="xMidYMid slice">
            <g className="impact-cracks-shadow">
              {[...CRACKS.rays, ...CRACKS.long].map((d, i) => (
                <path key={`s${i}`} d={d} pathLength={1} />
              ))}
            </g>
            <g className="impact-cracks-rays">
              {CRACKS.rays.map((d, i) => (
                <path key={`r${i}`} d={d} pathLength={1} />
              ))}
            </g>
            <g className="impact-cracks-long">
              {CRACKS.long.map((d, i) => (
                <path key={`l${i}`} d={d} pathLength={1} />
              ))}
            </g>
            <g className="impact-cracks-rings">
              {CRACKS.rings.map((d, i) => (
                <path key={`g${i}`} d={d} pathLength={1} />
              ))}
            </g>
          </svg>
          <svg className="impact-hand" viewBox="0 -20 400 900" preserveAspectRatio="xMidYMin meet">
            <defs>
              <filter id={`${uid}-rough`} x="-10%" y="-10%" width="120%" height="120%">
                <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="4" />
                <feDisplacementMap in="SourceGraphic" scale="12" xChannelSelector="R" yChannelSelector="G" />
              </filter>
              <filter id={`${uid}-pores`} x="-10%" y="-10%" width="120%" height="120%">
                <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="9" result="n" />
                <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -3.2 2.5" result="holes" />
                <feComposite in="SourceGraphic" in2="holes" operator="in" />
              </filter>
              <mask id={`${uid}-print`} maskUnits="userSpaceOnUse" x="-40" y="-20" width="480" height="900">
                <g fill="#fff" filter={`url(#${uid}-rough)`}>
                  <g filter={`url(#${uid}-pores)`}>
                    <HandShape creases />
                  </g>
                </g>
                {/* The hollow of the palm presses less blood onto the glass. */}
                <ellipse cx="214" cy="318" rx="46" ry="34" fill="#000" opacity="0.45" filter={`url(#${uid}-edge)`} />
              </mask>
              <mask id={`${uid}-trail`} maskUnits="userSpaceOnUse" x="-40" y="-20" width="480" height="900">
                <g fill="#fff" filter={`url(#${uid}-rough)`}>
                  <g filter={`url(#${uid}-pores)`} opacity="0.92">
                    {STREAKS.map((d, i) => (
                      <path key={i} d={d} />
                    ))}
                  </g>
                </g>
              </mask>
              {/* Wet blood: bright arterial red where it is thick, near black at the dry edges. */}
              <radialGradient id={`${uid}-blood`} cx="52%" cy="58%" r="62%">
                <stop offset="0" stopColor="#c0000f" />
                <stop offset="0.55" stopColor="#8e000b" />
                <stop offset="1" stopColor="#3e0004" />
              </radialGradient>
              <linearGradient id={`${uid}-drip`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#3e0004" />
                <stop offset="0.4" stopColor="#8e000b" />
                <stop offset="0.62" stopColor="#a8101a" />
                <stop offset="1" stopColor="#3a0003" />
              </linearGradient>
              <filter id={`${uid}-edge`} x="-10%" y="-10%" width="120%" height="120%">
                <feGaussianBlur stdDeviation="3" />
              </filter>
            </defs>
            {/* The smear: streaks left behind as the palm drags down. */}
            <g className="impact-trail" mask={`url(#${uid}-trail)`}>
              {/* The streak shapes stay put in the mask; only the blood fill grows down from the top. */}
              <g className="impact-reveal">
                <rect x="-40" y={STREAK_TOP} width="480" height={SLIDE + 200} fill="#8a000b" opacity="0.92" />
                <image href="/photo/scare/blood.webp" x="-40" y={STREAK_TOP} width="480" height={SLIDE + 200} preserveAspectRatio="xMidYMid slice" style={{ mixBlendMode: "hard-light" }} opacity="0.7" />
              </g>
            </g>
            {/* Splatter thrown off by the slap. */}
            <g className="impact-splat" fill="#7d000a">
              {SPLAT.map((s, i) => (
                <ellipse key={i} cx={f2(s.x)} cy={f2(s.y)} rx={f2(s.rx)} ry={f2(s.ry)} transform={`rotate(${f2(s.rot)} ${f2(s.x)} ${f2(s.y)})`} />
              ))}
            </g>
            {/* The print itself, dragging down slowly as it smears, with drips running off the heel. */}
            <g className="impact-print">
              <g className="impact-drips" fill={`url(#${uid}-drip)`}>
                {DRIPS.map((d, i) => (
                  <path key={i} className={d.c} d={d.d} />
                ))}
              </g>
              <g mask={`url(#${uid}-print)`} style={{ isolation: "isolate" }}>
                <rect x="-40" y="0" width="480" height="520" fill={`url(#${uid}-blood)`} />
                <image href="/photo/scare/blood.webp" x="-40" y="0" width="480" height="520" preserveAspectRatio="xMidYMid slice" style={{ mixBlendMode: "hard-light" }} opacity="0.85" />
              </g>
            </g>
          </svg>
          <div className="impact-vignette" />
        </div>
      ) : null}
      {phase === "message" ? (
        <div className="impact-message" role="alertdialog" aria-modal="true" aria-labelledby={`${uid}-line`} aria-describedby={`${uid}-ghost`}>
          <h2 id={`${uid}-line`} className="impact-line" data-text={line}>
            {line}
            {LINE_DRIPS.map((d, i) => (
              <svg
                key={i}
                className={`impact-line-drip ${d.c}`}
                viewBox="0 0 30 100"
                preserveAspectRatio="xMidYMin meet"
                style={{ left: d.left, height: d.h }}
                aria-hidden="true"
                focusable="false"
              >
                <path d={dripPath(15, 0, d.w, 97)} fill={`url(#${uid}-ldrip)`} />
              </svg>
            ))}
            <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
              <linearGradient id={`${uid}-ldrip`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#4a0005" />
                <stop offset="0.45" stopColor="#a8000e" />
                <stop offset="0.6" stopColor="#c4212b" />
                <stop offset="1" stopColor="#3e0004" />
              </linearGradient>
            </svg>
          </h2>
          {ghostText ? (
            <p id={`${uid}-ghost`} className="impact-ghost">
              {ghostText}
            </p>
          ) : null}
          <div className="impact-actions">
            {showRetry ? (
              <button ref={firstBtn} type="button" className="btn impact-btn impact-btn-retry" data-testid="scare-retry" onClick={onTryAgain}>
                Try again
              </button>
            ) : null}
            {!showRetry && onward ? (
              <a ref={firstBtn} className="btn impact-btn" data-testid="scare-onward" href={onward.href}>
                {onward.label}
              </a>
            ) : showRetry && hideRead ? null : (
              <button ref={showRetry ? undefined : firstBtn} type="button" className="btn impact-btn" data-testid="scare-read" onClick={onRead}>
                Read the letter
              </button>
            )}
            {onClosePreview ? (
              <button type="button" className="btn impact-btn" data-testid="scare-close-preview" onClick={onClosePreview}>
                Close preview
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
