"use client";

import type { CSSProperties } from "react";
import { RitualShell } from "./RitualShell";
import type { RitualProps } from "./types";
import "./unwrap.css";

/**
 * Christmas: unwrap the gift (Requirement 41). Drag the paper to the right to tear it, or press the button.
 *
 * Real photographs (docs/attributions/christmas.md): the wrapped gift by the tree fills the stage. The
 * tear runs across it along a jagged edge and uncovers the open wooden box among pine and fairy lights.
 * Wish: golden light pours out of the box, glints and a small star rise. Dread: the lights drain out of
 * the same photo until the box is a hole of dark, the dust stops in mid-air, then "Look inside".
 *
 * The drawing never receives the mood. Everything after the gesture is driven by `data-step` on the shell
 * root (unwrap.css), so the wait screen is the same markup in both moods (41.3).
 *
 * One SVG over the whole stage (viewBox 0 0 90 160, the 9:16 photos). The tear is two nested groups moved
 * in opposite directions: the outer one carries the jagged clip and the paper fibres, the inner one holds
 * the gift photo still, so the edge sweeps across while the picture stays put. No SVG `transform`
 * attributes: the shell's reduced-motion rule clears every transform inside the visual.
 */

const PHOTO = "/photo/christmas";

/** A fixed-seed generator, so the torn edge is the same on the server, the client and every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const rnd = seeded(1225);
/** The torn edge, top to bottom of the stage: uneven steps, a slow wander and small sharp teeth. */
const EDGE: (readonly [number, number])[] = [];
for (let y = -2, i = 0; y < 162; i++) {
  EDGE.push([-3 + 1.3 * Math.sin(i * 0.37) + 0.7 * Math.sin(i * 1.9) + (i % 2 ? 0.55 : -0.5) * (0.4 + rnd()), y]);
  y += 0.9 + rnd() * 1.6;
}
EDGE.push([-3, 162]);
const fmt = (n: number) => n.toFixed(2);
const line = (dx: number) => EDGE.map(([x, y], i) => `${i ? "L" : "M"}${fmt(x + dx)} ${fmt(y)}`).join("");
/** The tear window: jagged on the left, open far to the right. At rest the teeth sit just off the stage. */
const TEAR_CLIP = `${line(0)}L300 162L300 -2Z`;
const FIBRES = line(0.25);
/** The torn flap, rolled back over the paper just right of the edge: jagged on the left, soft on the right. */
const CURL = `${line(0.15)}${[...EDGE]
  .reverse()
  .map(([, y], i) => `L${fmt(0.2 + 0.5 * Math.sin(y * 0.11) + (i % 3) * 0.08)} ${fmt(y)}`)
  .join("")}Z`;

function star(cx: number, cy: number, R: number, r: number): string {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r : R;
    return `${(cx + d * Math.cos(a)).toFixed(2)} ${(cy + d * Math.sin(a)).toFixed(2)}`;
  });
  return `M${pts.join("L")}Z`;
}

/** A four-pointed glint. */
function glint(cx: number, cy: number, s: number): string {
  const k = s * 0.14;
  return [
    `M${cx} ${cy - s}`,
    `Q${cx + k} ${cy - k} ${cx + s} ${cy}`,
    `Q${cx + k} ${cy + k} ${cx} ${cy + s}`,
    `Q${cx - k} ${cy + k} ${cx - s} ${cy}`,
    `Q${cx - k} ${cy - k} ${cx} ${cy - s}Z`,
  ].join("");
}

/** Glints that rise out of the box, each fading in and out once. Stage units. */
const SPARKS = [
  { x: 30, y: 52, s: 2.2, d: 0.55 },
  { x: 52, y: 44, s: 2.8, d: 0.7 },
  { x: 38, y: 34, s: 1.8, d: 0.9 },
  { x: 60, y: 30, s: 1.6, d: 0.62 },
  { x: 22, y: 40, s: 1.7, d: 1.0 },
  { x: 68, y: 48, s: 2, d: 0.82 },
  { x: 46, y: 22, s: 2.2, d: 1.15 },
  { x: 28, y: 18, s: 1.5, d: 1.28 },
  { x: 64, y: 16, s: 1.7, d: 1.05 },
  { x: 44, y: 46, s: 1.4, d: 1.38 },
];

/**
 * Dust in the warm light, drifting slowly. x: column in %, y: resting height in % (reduced motion),
 * s: size px, t: drift s, d: delay s, w: sway px, o: opacity.
 */
const MOTES = [
  { x: 6, y: 18, s: 3, t: 16, d: -3, w: 9, o: 0.55 },
  { x: 15, y: 62, s: 2, t: 19, d: -9, w: 6, o: 0.45 },
  { x: 24, y: 8, s: 3.5, t: 14, d: -5, w: 12, o: 0.6 },
  { x: 34, y: 40, s: 2, t: 18, d: -1, w: 7, o: 0.45 },
  { x: 42, y: 74, s: 2.5, t: 17, d: -11, w: 10, o: 0.5 },
  { x: 53, y: 12, s: 2, t: 20, d: -6, w: 6, o: 0.45 },
  { x: 61, y: 30, s: 3, t: 15, d: -8, w: 11, o: 0.55 },
  { x: 70, y: 84, s: 2, t: 19, d: -2, w: 7, o: 0.45 },
  { x: 78, y: 22, s: 3.5, t: 16, d: -10, w: 12, o: 0.6 },
  { x: 87, y: 52, s: 2, t: 18, d: -4, w: 8, o: 0.45 },
  { x: 94, y: 6, s: 2.5, t: 17, d: -7, w: 9, o: 0.5 },
  { x: 48, y: 46, s: 1.5, t: 21, d: -13, w: 5, o: 0.4 },
];

function Motes() {
  return (
    <div className="uw-motes">
      {MOTES.map((f, i) => (
        <span
          key={i}
          style={{ "--x": `${f.x}%`, "--y": `${f.y}%`, "--s": `${f.s}px`, "--t": `${f.t}s`, "--d": `${f.d}s`, "--w": `${f.w}px`, "--o": f.o } as CSSProperties}
        >
          <i />
        </span>
      ))}
    </div>
  );
}

/** The scene. Static markup; only the shell's data-step and --ritual-drag change how it looks. */
function Scene() {
  return (
    <svg className="uw-svg" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <clipPath id="uw-tear-clip">
          <path d={TEAR_CLIP} />
        </clipPath>
        <linearGradient id="uw-curl" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#cfc6b4" />
          <stop offset="0.35" stopColor="#fbf7ee" />
          <stop offset="0.75" stopColor="#e2d9c6" />
          <stop offset="1" stopColor="#8d8270" />
        </linearGradient>
        <linearGradient id="uw-shadow" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.55" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="uw-gold" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fffbe8" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#ffe08e" stopOpacity="0.7" />
          <stop offset="1" stopColor="#ffb648" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="uw-ray" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#fff0c2" stopOpacity="0.85" />
          <stop offset="0.55" stopColor="#ffd98a" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="uw-hole" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#000" stopOpacity="0.95" />
          <stop offset="0.6" stopColor="#000" stopOpacity="0.6" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="uw-star-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff6d6" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#ffd77a" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffd77a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="uw-star" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#fffbea" />
          <stop offset="0.5" stopColor="#f5cf62" />
          <stop offset="1" stopColor="#c99a45" />
        </linearGradient>
        <filter id="uw-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
      </defs>

      {/* Under the paper: the open box, warm. Dread drains it to dark over the same picture. */}
      <image href={`${PHOTO}/box-wish.webp`} width="90" height="160" preserveAspectRatio="xMidYMid slice" />
      <image className="uw-box-dread" href={`${PHOTO}/box-dread.webp`} width="90" height="160" preserveAspectRatio="xMidYMid slice" />

      {/* Dread: the inside of the box, darker than the dark, breathing. */}
      <ellipse className="uw-hole" cx="38" cy="66" rx="17" ry="13" fill="url(#uw-hole)" />

      {/* Wish: golden light pours out of the box. */}
      <g className="uw-light" style={{ mixBlendMode: "screen" }}>
        <g className="uw-rays" filter="url(#uw-soft)">
          <path d="M16 66L62 56L104 -10L-14 -10Z" fill="url(#uw-ray)" />
          <path d="M30 64L18 -10L26 -10Z" fill="url(#uw-ray)" />
          <path d="M46 60L52 -10L60 -10Z" fill="url(#uw-ray)" />
          <path d="M58 58L86 -4L92 4Z" fill="url(#uw-ray)" />
        </g>
        <ellipse cx="38" cy="66" rx="24" ry="15" fill="url(#uw-gold)" />
        <ellipse cx="38" cy="64" rx="12" ry="7" fill="#fff7dc" opacity="0.7" filter="url(#uw-soft)" />
      </g>

      {/* The wrapped gift, torn along a jagged edge that follows the drag. */}
      <g className="uw-paper">
        <g className="uw-peek">
          <g className="uw-tear-move">
            <rect x="-14" y="-2" width="11" height="164" fill="url(#uw-shadow)" />
          </g>
          <g className="uw-tear-move" clipPath="url(#uw-tear-clip)">
            <g className="uw-peek-hold">
              <g className="uw-tear-hold">
                <image href={`${PHOTO}/gift.webp`} width="90" height="160" preserveAspectRatio="xMidYMid slice" />
              </g>
            </g>
            <path d={FIBRES} stroke="#f7f2e6" strokeWidth="0.7" fill="none" strokeLinejoin="round" />
          </g>
          {/* The torn flap rolled back at the edge: the white back of the paper. */}
          <g className="uw-tear-move uw-curl">
            <path d={CURL} fill="url(#uw-curl)" />
            <path d={FIBRES} stroke="#fffdf6" strokeWidth="0.4" fill="none" strokeLinejoin="round" opacity="0.9" />
          </g>
        </g>
      </g>

      {/* Wish: glints and a small star rise out of the light. */}
      <g className="uw-sparks">
        {SPARKS.map((s, i) => (
          <path key={i} className="uw-spark" d={glint(s.x, s.y, s.s)} fill={i % 3 ? "#fff3c4" : "#ffd77a"} style={{ "--sd": `${s.d}s` } as CSSProperties} />
        ))}
      </g>
      <g className="uw-star">
        <circle cx="40" cy="30" r="13" fill="url(#uw-star-glow)" />
        <path d={glint(40, 30, 7.5)} fill="#fff3c4" opacity="0.4" />
        <path d={star(40, 30, 5.4, 2.3)} fill="url(#uw-star)" stroke="#fff6d6" strokeWidth="0.3" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function Unwrap(props: RitualProps) {
  return (
    <RitualShell
      {...props}
      kind="unwrap"
      actionLabel="Unwrap the gift"
      againLabel="Look inside"
      hint="Tear the paper, or press the button."
      againHint="Something is in there. Press Look inside."
      drag="right"
      sounds={{ gesture: "tear", reward: "chime", dud: "creak" }}
      announce={{ reward: "The gift is open.", dud: "The lid opens. It is dark inside." }}
    >
      {() => (
        <div className="uw-scene">
          <Scene />
          <div className="uw-bloom" />
          <div className="uw-cold" />
          <Motes />
          <div className="uw-floor" />
        </div>
      )}
    </RitualShell>
  );
}
