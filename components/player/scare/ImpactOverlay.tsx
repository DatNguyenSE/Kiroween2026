"use client";

/**
 * The palm slam that ends the Hand_Scare (spirit board sprint, rituals-contract.md).
 *
 *   <ImpactOverlay kind="wrong" | "tooEasy" recipientName ghostText reduced onTryAgain onRead />
 *
 * Mount it at the moment of impact. It portals to `document.body` as a fixed full-viewport layer
 * (z-index 1001, above the HandScare at 1000) and runs three phases, exposed as `data-phase`:
 *   impact  (0 to IMPACT_MS): the glass cracks outward from the palm in 250 ms (a real cracked-glass
 *           photo revealed by a growing circle, plus SVG cracks drawn outward), a bloody handprint slams
 *           on and smears down with drips, a red vignette closes in, and the page shakes (a decaying
 *           transform on `document.documentElement` for about 600 ms, restored exactly afterwards).
 *   black   (IMPACT_MS to +BLACK_MS): a cut to black.
 *   message (then, untimed): blood text "Wrong, {name}." or "Did you really think it would be that
 *           easy, {name}?", the Ghost_Text below, then "Try again" (`scare-retry`, wrong only) and
 *           "Read the letter" (`scare-read`). The first button takes focus.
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
  onTryAgain: () => void;
  onRead: () => void;
}

/** How long the cracked glass and the smearing print hold before the cut to black. */
export const IMPACT_MS = 1500;
/** How long the screen stays black before the message. */
export const BLACK_MS = 450;
const SHAKE_MS = 620;

export function impactLine(kind: ImpactKind, recipientName: string): string {
  const name = recipientName.trim();
  if (kind === "wrong") return name ? `Wrong, ${name}.` : "Wrong.";
  return name ? `Did you really think it would be that easy, ${name}?` : "Did you really think it would be that easy?";
}

/** Jagged rays and broken rings for the drawn cracks, in a -50..50 box around the palm. Deterministic. */
function crackPaths(): { rays: string[]; rings: string[] } {
  let seed = 1337;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rays: string[] = [];
  const n = 11;
  for (let i = 0; i < n; i++) {
    let a = (i / n) * Math.PI * 2 + rnd() * 0.4;
    let r = 1.5 + rnd() * 2;
    let d = `M${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
    const reach = 16 + rnd() * 18;
    while (r < reach) {
      r += 2 + rnd() * 5;
      a += (rnd() - 0.5) * 0.5;
      d += ` L${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
    }
    rays.push(d);
  }
  const rings: string[] = [];
  for (const base of [6, 13]) {
    let a0 = rnd() * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const span = 0.6 + rnd() * 0.9;
      const pts: string[] = [];
      for (let s = 0; s <= 6; s++) {
        const a = a0 + (span * s) / 6;
        const r = base + (rnd() - 0.5) * 2.4;
        pts.push(`${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`);
      }
      rings.push(`M${pts.join(" L")}`);
      a0 += span + 0.4 + rnd() * 0.8;
    }
  }
  return { rays, rings };
}
const CRACKS = crackPaths();

/** A tapered drip with a heavy round bead at the end, hanging from (x, y). */
function dripPath(x: number, y: number, w: number, len: number): string {
  const h = w / 2;
  const b = w * 0.62;
  const end = y + len - b;
  return (
    `M${x - h * 0.7} ${y} C${x - h * 0.55} ${y + len * 0.45}, ${x - h * 0.35} ${end - b * 1.4}, ${x - b} ${end} ` +
    `A${b} ${b} 0 1 0 ${x + b} ${end} C${x + h * 0.35} ${end - b * 1.4}, ${x + h * 0.55} ${y + len * 0.45}, ${x + h * 0.7} ${y} Z`
  );
}
const DRIPS = [
  { c: "d1", d: dripPath(156, 430, 16, 250) },
  { c: "d2", d: dripPath(204, 455, 22, 370) },
  { c: "d3", d: dripPath(238, 448, 12, 190) },
  { c: "d4", d: dripPath(282, 410, 18, 300) },
  { c: "d5", d: dripPath(312, 330, 11, 170) },
  { c: "d3", d: dripPath(178, 462, 10, 140) },
];
const noopSubscribe = () => () => {};

/** The palm print, in a 400 x 520 box: palm, thumb and four fingers, with crease gaps cut by the mask. */
/** Fingers as [base x, base y, angle in degrees, length, width]; each prints as separate pads with joint gaps. */
const FINGERS: [number, number, number, number, number][] = [
  [152, 256, -9, 186, 50],
  [206, 246, -1, 212, 53],
  [258, 252, 7, 194, 50],
  [304, 276, 18, 148, 42],
];
const PADS: [number, number, number][] = [
  // [start, end, width factor] as fractions of the finger length, from the palm outward. Thin joint gaps
  // keep one finger silhouette (wide gaps read as a paw print).
  [-0.04, 0.47, 1],
  [0.5, 0.76, 0.97],
  [0.79, 1, 0.94],
];

function HandShape({ creases }: { creases: boolean }) {
  return (
    <>
      {/* Palm with the thenar mound at lower left and the heel of the hand. */}
      <path d="M130 254 C 104 300, 92 380, 132 438 C 172 492, 272 494, 312 448 C 338 410, 340 322, 328 266 C 292 238, 172 234, 130 254 Z" />
      {FINGERS.map(([x, y, a, len, w], f) => (
        <g key={f} transform={`rotate(${a} ${x} ${y})`}>
          {PADS.map(([s, e, k], p) => (
            <rect key={p} x={x - (w * k) / 2} y={y - len * e} width={w * k} height={len * (e - s)} rx={p === 2 ? (w * k) / 2 : w * k * 0.3} />
          ))}
        </g>
      ))}
      {/* Thumb: one long pad growing out of the mound. */}
      <rect x="108" y="250" width="56" height="150" rx="28" transform="rotate(-42 136 392)" />
      {creases ? (
        <g fill="none" stroke="#000" strokeLinecap="round">
          <path d="M152 300 C 200 284, 262 288, 318 304 M134 356 C 176 330, 226 330, 270 352 M186 296 C 160 360, 166 418, 196 462" strokeWidth="5" opacity="0.75" />
        </g>
      ) : null}
    </>
  );
}

export function ImpactOverlay({ kind, recipientName, ghostText, reduced, onTryAgain, onRead }: ImpactOverlayProps) {
  // True only in the browser, so the portal never renders on the server.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [phase, setPhase] = useState<ImpactPhase>("impact");
  const rootRef = useRef<HTMLDivElement>(null);
  const firstBtn = useRef<HTMLButtonElement>(null);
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
              {CRACKS.rays.map((d, i) => (
                <path key={`s${i}`} d={d} pathLength={1} />
              ))}
            </g>
            <g className="impact-cracks-rays">
              {CRACKS.rays.map((d, i) => (
                <path key={`r${i}`} d={d} pathLength={1} />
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
              </mask>
              <mask id={`${uid}-trail`} maskUnits="userSpaceOnUse" x="-40" y="-20" width="480" height="900">
                <g fill="#fff" filter={`url(#${uid}-rough)`} opacity="0.85">
                  <rect x="124" y="90" width="36" height="420" rx="18" />
                  <rect x="186" y="60" width="38" height="440" rx="19" />
                  <rect x="246" y="86" width="36" height="410" rx="18" />
                  <rect x="302" y="150" width="28" height="330" rx="14" />
                  <rect x="140" y="270" width="160" height="230" rx="70" opacity="0.6" />
                </g>
              </mask>
              {/* Wet blood: bright arterial red where it is thick, near black at the dry edges. */}
              <radialGradient id={`${uid}-blood`} cx="50%" cy="48%" r="62%">
                <stop offset="0" stopColor="#c0000f" />
                <stop offset="0.55" stopColor="#8e000b" />
                <stop offset="1" stopColor="#3e0004" />
              </radialGradient>
              <linearGradient id={`${uid}-drip`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#4a0005" />
                <stop offset="0.35" stopColor="#a3000d" />
                <stop offset="0.5" stopColor="#d23a40" />
                <stop offset="0.65" stopColor="#9a000c" />
                <stop offset="1" stopColor="#3e0004" />
              </linearGradient>
              <filter id={`${uid}-edge`} x="-10%" y="-10%" width="120%" height="120%">
                <feGaussianBlur stdDeviation="3" />
              </filter>
            </defs>
            {/* The smear: streaks left behind as the palm drags down. */}
            <g className="impact-trail" mask={`url(#${uid}-trail)`}>
              <rect x="-40" y="0" width="480" height="560" fill="#8a000b" opacity="0.9" />
              <image href="/photo/scare/blood.webp" x="-40" y="0" width="480" height="560" preserveAspectRatio="xMidYMid slice" style={{ mixBlendMode: "hard-light" }} opacity="0.7" />
            </g>
            {/* Drips running from the bottom of the print. */}
            <g className="impact-drips" fill={`url(#${uid}-drip)`}>
              {DRIPS.map((d, i) => (
                <path key={i} className={d.c} d={d.d} />
              ))}
            </g>
            {/* The print itself, sliding down a little as it smears. */}
            <g className="impact-print">
              {/* A dark wet rim under the print gives it thickness on the glass. */}
              <g fill="#1f0002" opacity="0.8" filter={`url(#${uid}-edge)`} transform="translate(0 4)">
                <HandShape creases={false} />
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
            <button ref={showRetry ? undefined : firstBtn} type="button" className="btn impact-btn" data-testid="scare-read" onClick={onRead}>
              Read the letter
            </button>
          </div>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
