"use client";

import type { CSSProperties } from "react";
import { RitualShell } from "./RitualShell";
import type { RitualProps } from "./types";
import "./unwrap.css";

/**
 * Christmas: unwrap the gift (Requirement 41). Drag the paper to the right to tear it, or press the button.
 * Wish: the lid lifts on golden light and a small star rises. Dread: the lid lifts a crack on darkness,
 * the warm light drains, the snow stops in mid-air and the dark seeps over the rim, then "Look inside".
 *
 * The drawing never receives the mood. Everything after the gesture is driven by `data-step` on the shell
 * root (unwrap.css), so the wait screen is the same markup in both moods (41.3).
 *
 * One SVG: the ivory box (the letter's stationery), the paper on its front that tears along a jagged edge,
 * and the wrapped lid with a satin bow and a gift tag. The tear is two nested groups moved in opposite
 * directions: the outer one carries the jagged clip and the paper fibres, the inner one holds the paper
 * still, so the edge sweeps across while the paper stays put. No SVG `transform` attributes: the shell's
 * reduced-motion rule clears every transform inside the visual.
 */

/** A fixed-seed generator, so the torn edge is the same on the server, the client and every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const rnd = seeded(1225);
/** The torn edge from y = 108 to y = 228: uneven steps, a slow wander and small sharp teeth. */
const EDGE: (readonly [number, number])[] = [];
for (let y = 108, i = 0; y < 228; i++) {
  EDGE.push([22 + 3.6 + 2.2 * Math.sin(i * 0.55) + (i % 2 ? 1.6 : -1.4) * (0.4 + rnd()), y]);
  y += 1.6 + rnd() * 2.6;
}
EDGE.push([25, 228]);
const fmt = (n: number) => n.toFixed(1);
const line = (dx: number) => EDGE.map(([x, y], i) => `${i ? "L" : "M"}${fmt(x + dx)} ${fmt(y)}`).join("");
/** The tear window: jagged on the left, open far to the right. At rest the teeth sit left of the box. */
const TEAR_CLIP = `${line(0)}L420 228L420 108Z`;
const FIBRES = line(1);
const PAPER_EDGE = line(2.4);
/** The torn flap, rolled back over the paper just right of the edge: jagged on the left, soft on the right. */
const CURL = `${line(0.6)}${[...EDGE]
  .reverse()
  .map(([, y], i) => `L${fmt(35.5 + 1.2 * Math.sin(y * 0.09) + (i % 3) * 0.25)} ${fmt(y)}`)
  .join("")}Z`;
/** The paper on the box front, with its bottom-left corner folded back. */
const PAPER = "M34 116H166V222H57Q44 212 34 197Z";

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

/** A drip of darkness hanging from the rim: a wide lip, a thin neck, a heavy bead at the end. */
function drip(x: number, w: number, len: number): string {
  const c = x + w / 2;
  const r = w * 0.36;
  const end = 115 + len;
  return [
    `M${fmt(x - 2)} 115.5`,
    `C${fmt(x + w * 0.1)} 116.5 ${fmt(c - w * 0.16)} ${fmt(115 + len * 0.45)} ${fmt(c - r)} ${fmt(end)}`,
    `A${fmt(r)} ${fmt(r * 1.15)} 0 1 0 ${fmt(c + r)} ${fmt(end)}`,
    `C${fmt(c + w * 0.16)} ${fmt(115 + len * 0.45)} ${fmt(x + w * 0.9)} 116.5 ${fmt(x + w + 2)} 115.5Z`,
  ].join("");
}
const SEEP = [
  { x: 52, w: 7, len: 19, d: 0.55 },
  { x: 79, w: 4.5, len: 8, d: 0.85 },
  { x: 116, w: 9, len: 31, d: 0.65 },
  { x: 146, w: 5, len: 13, d: 0.95 },
];
/** The dark lip along the rim, uneven where it spills. */
const RIM_SEEP = `M33 114.2H167V116.6${[160, 150, 138, 126, 112, 98, 86, 72, 60, 46, 36]
  .map((x, i) => `Q${x + 5} ${i % 2 ? 119.4 : 117.2} ${x} ${i % 2 ? 117 : 118.2}`)
  .join("")}L33 117Z`;

/** Glints that rise out of the light, each fading in and out once. */
const SPARKS = [
  { x: 62, y: 52, s: 5, d: 0.6 },
  { x: 140, y: 40, s: 6.5, d: 0.75 },
  { x: 84, y: 14, s: 4.5, d: 0.92 },
  { x: 126, y: 78, s: 3.5, d: 0.68 },
  { x: 42, y: 88, s: 4, d: 1.02 },
  { x: 162, y: 84, s: 4.5, d: 0.86 },
  { x: 108, y: -6, s: 5, d: 1.18 },
  { x: 60, y: -18, s: 3.5, d: 1.3 },
  { x: 146, y: -10, s: 4, d: 1.08 },
  { x: 114, y: 36, s: 3, d: 1.4 },
  { x: 30, y: 30, s: 3, d: 1.22 },
  { x: 172, y: 20, s: 3.5, d: 1.34 },
];

/**
 * Snow behind the gift (small, slow) and a few blurred flakes in front of it.
 * x: column in %, y: resting height in % (reduced motion), s: size px, t: fall s, d: delay s, w: sway px.
 */
const FAR = [
  { x: 5, y: 18, s: 3, t: 12, d: -3, w: 9, o: 0.7 },
  { x: 14, y: 62, s: 2, t: 15, d: -9, w: 6, o: 0.55 },
  { x: 23, y: 8, s: 4, t: 10, d: -5, w: 12, o: 0.8 },
  { x: 33, y: 40, s: 2.5, t: 14, d: -1, w: 7, o: 0.55 },
  { x: 41, y: 74, s: 3, t: 13, d: -11, w: 10, o: 0.65 },
  { x: 52, y: 12, s: 2.5, t: 16, d: -6, w: 6, o: 0.55 },
  { x: 60, y: 30, s: 3, t: 11, d: -8, w: 11, o: 0.7 },
  { x: 69, y: 84, s: 2, t: 15, d: -2, w: 7, o: 0.55 },
  { x: 77, y: 22, s: 4, t: 12, d: -10, w: 12, o: 0.75 },
  { x: 86, y: 52, s: 2.5, t: 14, d: -4, w: 8, o: 0.55 },
  { x: 93, y: 6, s: 3, t: 13, d: -7, w: 9, o: 0.65 },
  { x: 47, y: 46, s: 2, t: 17, d: -13, w: 5, o: 0.5 },
  { x: 28, y: 92, s: 2.5, t: 12.5, d: -12, w: 8, o: 0.55 },
  { x: 82, y: 66, s: 3, t: 13.5, d: -1.5, w: 10, o: 0.6 },
];
const NEAR = [
  { x: 9, y: 34, s: 6, t: 9, d: -2, w: 16, o: 0.55 },
  { x: 36, y: 90, s: 5, t: 10, d: -7, w: 14, o: 0.45 },
  { x: 71, y: 14, s: 7, t: 8.5, d: -4.5, w: 18, o: 0.5 },
  { x: 91, y: 70, s: 5, t: 11, d: -9, w: 12, o: 0.45 },
];

function Snow({ flakes, className }: { flakes: typeof FAR; className: string }) {
  return (
    <div className={`uw-snow ${className}`}>
      {flakes.map((f, i) => (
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

/** The gift. Static markup; only the shell's data-step and --ritual-drag change how it looks. */
function Gift() {
  return (
    <svg className="uw-svg" viewBox="0 40 200 194" aria-hidden="true">
      <defs>
        <pattern id="uw-pat" width="18" height="18" patternUnits="userSpaceOnUse">
          <path d={glint(5, 5, 3)} fill="#e0bd6a" opacity="0.85" />
          <path d={glint(14, 14, 1.8)} fill="#f1dfae" opacity="0.5" />
          <circle cx="14" cy="5" r="0.6" fill="#f6ecd0" opacity="0.55" />
          <circle cx="5" cy="14" r="0.6" fill="#f6ecd0" opacity="0.55" />
        </pattern>
        <linearGradient id="uw-paper-shade" x1="0" y1="0" x2="1" y2="0.25">
          <stop offset="0" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.34" />
        </linearGradient>
        <linearGradient id="uw-under-lid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.45" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="uw-ivory" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.6" stopColor="#f8eed8" />
          <stop offset="1" stopColor="#ecdcb8" />
        </linearGradient>
        <linearGradient id="uw-side" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0" />
          <stop offset="0.7" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#5a3b20" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient id="uw-lit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd77a" stopOpacity="0.75" />
          <stop offset="0.5" stopColor="#ffe2a0" stopOpacity="0.18" />
          <stop offset="1" stopColor="#ffe2a0" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="uw-flap" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#fbf4e4" />
          <stop offset="1" stopColor="#d6c49c" />
        </linearGradient>
        <linearGradient id="uw-satin" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5e0a10" />
          <stop offset="0.3" stopColor="#a3121b" />
          <stop offset="0.5" stopColor="#e0525a" />
          <stop offset="0.7" stopColor="#a3121b" />
          <stop offset="1" stopColor="#5e0a10" />
        </linearGradient>
        <linearGradient id="uw-loop" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#e4545c" />
          <stop offset="0.45" stopColor="#b2161f" />
          <stop offset="1" stopColor="#5e0a10" />
        </linearGradient>
        <linearGradient id="uw-tail" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b2161f" />
          <stop offset="1" stopColor="#6e0c13" />
        </linearGradient>
        <linearGradient id="uw-curl" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d9c8a2" />
          <stop offset="0.3" stopColor="#fffaf0" />
          <stop offset="0.7" stopColor="#e6d6b2" />
          <stop offset="1" stopColor="#a8936a" />
        </linearGradient>
        <linearGradient id="uw-curl-shadow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.45" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="uw-tear-shadow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3a2410" stopOpacity="0" />
          <stop offset="1" stopColor="#3a2410" stopOpacity="0.4" />
        </linearGradient>
        <radialGradient id="uw-floor" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#000" stopOpacity="0.6" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="uw-gold-in" cx="0.5" cy="0.9" r="0.75">
          <stop offset="0" stopColor="#fffdf0" />
          <stop offset="0.45" stopColor="#ffe08e" />
          <stop offset="1" stopColor="#d89a36" />
        </radialGradient>
        <linearGradient id="uw-ray" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ffeebd" stopOpacity="0.95" />
          <stop offset="0.5" stopColor="#ffd98a" stopOpacity="0.36" />
          <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="uw-leak" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#000" stopOpacity="0.9" />
          <stop offset="0.6" stopColor="#000" stopOpacity="0.5" />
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
          <feGaussianBlur stdDeviation="2.6" />
        </filter>
        <filter id="uw-blur" x="-50%" y="-200%" width="200%" height="500%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
        <clipPath id="uw-body-clip">
          <rect x="34" y="116" width="132" height="106" />
        </clipPath>
        <clipPath id="uw-tear-clip">
          <path d={TEAR_CLIP} />
        </clipPath>
      </defs>

      {/* Dread: the room around the gift goes darker than the dark. */}
      <ellipse className="uw-leak" cx="100" cy="118" rx="118" ry="84" fill="url(#uw-leak)" />
      <ellipse cx="100" cy="224" rx="88" ry="8" fill="url(#uw-floor)" />

      {/* The box under the paper: the same stationery as the letter, gold frame and a star. */}
      <g className="uw-box">
        <rect x="34" y="116" width="132" height="106" rx="1.5" fill="url(#uw-ivory)" />
        <rect x="34" y="116" width="132" height="106" rx="1.5" fill="url(#uw-side)" />
        <rect x="40" y="130" width="120" height="86" rx="1" fill="none" stroke="#b8893a" strokeWidth="0.8" />
        <rect x="42.4" y="132.4" width="115.2" height="81.2" rx="0.8" fill="none" stroke="#b8893a" strokeWidth="0.3" />
        <path d={star(100, 170, 9, 3.8)} fill="#c99a45" />
        <path d="M86 188c4.5-3 9.5-3 14 0 4.5-3 9.5-3 14 0" stroke="#b8232f" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <rect className="uw-box-lit" x="34" y="116" width="132" height="106" rx="1.5" fill="url(#uw-lit)" />
        {/* A defined edge, so the ivory box holds its shape against the ivory letter behind it. */}
        <rect x="34.4" y="116.4" width="131.2" height="105.2" rx="1.3" fill="none" stroke="#8a6428" strokeWidth="0.8" opacity="0.55" />
        <path d="M166 117V222" stroke="#5a3b20" strokeWidth="1.6" opacity="0.25" />
      </g>

      {/* The opening, hidden under the lid until it lifts. */}
      <path d="M34 116H166L159 105H41Z" fill="#1a0f08" />
      <path className="uw-in-gold" d="M34 116H166L159 105H41Z" fill="url(#uw-gold-in)" />
      <path className="uw-in-dark" d="M34 116H166L159 105H41Z" fill="#000" />
      <path d="M34 116H166" stroke="#fffaf0" strokeWidth="0.6" opacity="0.7" />

      {/* Dread: darkness seeps over the rim and down the box. */}
      <g className="uw-seep">
        <path d={RIM_SEEP} fill="#000" />
        {SEEP.map((s, i) => (
          <g key={i} className="uw-drip" style={{ "--sd": `${s.d}s` } as CSSProperties}>
            <path d={drip(s.x, s.w, s.len)} fill="#000" />
            <path d={`M${fmt(s.x + s.w * 0.36)} 118V${fmt(115 + s.len * 0.8)}`} stroke="#6a7484" strokeWidth="0.5" strokeLinecap="round" opacity="0.5" />
          </g>
        ))}
      </g>

      {/* The paper on the front of the box, torn along a jagged edge that follows the drag. */}
      <g className="uw-paper" clipPath="url(#uw-body-clip)">
        <g className="uw-tear-move">
          <rect x="6" y="108" width="17" height="120" fill="url(#uw-tear-shadow)" />
        </g>
        <g className="uw-tear-move" clipPath="url(#uw-tear-clip)">
          <g className="uw-tear-hold">
            <path d={PAPER} fill="#1f4a2c" />
            <path d={PAPER} fill="url(#uw-pat)" />
            <path d={PAPER} fill="url(#uw-paper-shade)" />
            <rect x="34" y="116" width="132" height="16" fill="url(#uw-under-lid)" />
            {/* A corner already folded back: the hint that this paper wants to come off. */}
            <path d="M34 197Q44 212 57 222Q57 208 64 196Q48 201 34 197Z" fill="#000" opacity="0.25" />
            <path d="M34 197Q44 212 57 222Q55 207 61 194Q46 199 34 197Z" fill="url(#uw-flap)" />
            <path d="M34 197Q44 212 57 222" stroke="#c9b68c" strokeWidth="0.5" fill="none" />
          </g>
          <path d={PAPER_EDGE} stroke="#0f2a1b" strokeWidth="1" fill="none" opacity="0.55" />
          <path d={FIBRES} stroke="#f6efe0" strokeWidth="1.6" fill="none" strokeLinejoin="round" />
        </g>
        {/* The torn flap rolled back at the edge, with its shadow on the paper. */}
        <g className="uw-tear-move uw-curl">
          <rect x="33" y="108" width="9" height="120" fill="url(#uw-curl-shadow)" />
          <path d={CURL} fill="url(#uw-curl)" />
          <path d={FIBRES} stroke="#fffdf6" strokeWidth="0.9" fill="none" strokeLinejoin="round" opacity="0.9" />
        </g>
      </g>

      {/* Wish: golden light pours out. */}
      <g className="uw-rays" filter="url(#uw-soft)">
        <path d="M42 112L158 112L218 -90L-18 -90Z" fill="url(#uw-ray)" />
        <path d="M88 112L66 -90L80 -90Z" fill="url(#uw-ray)" />
        <path d="M110 112L126 -90L140 -90Z" fill="url(#uw-ray)" />
        <path d="M60 112L8 -40L22 -46Z" fill="url(#uw-ray)" />
        <path d="M142 112L190 -44L204 -36Z" fill="url(#uw-ray)" />
      </g>
      <ellipse className="uw-rim" cx="100" cy="110" rx="70" ry="7" fill="#fff3c4" filter="url(#uw-blur)" />

      {/* The lid, wrapped in the same paper, with the ribbon, the bow and the tag. */}
      <g className="uw-lid">
        <rect className="uw-lid-shadow" x="34" y="121" width="132" height="9" fill="url(#uw-under-lid)" />
        <path d="M26 92H174L168 85H32Z" fill="#2a5c39" />
        <path d="M26 92H174L168 85H32Z" fill="url(#uw-pat)" opacity="0.7" />
        <rect x="26" y="92" width="148" height="30" rx="1.5" fill="#1f4a2c" />
        <rect x="26" y="92" width="148" height="30" rx="1.5" fill="url(#uw-pat)" />
        <rect x="26" y="92" width="148" height="30" rx="1.5" fill="url(#uw-paper-shade)" />
        <path d="M26 92.4H174" stroke="#fff" strokeWidth="0.5" opacity="0.25" />
        <path d="M26 121.6H174" stroke="#000" strokeWidth="0.8" opacity="0.35" />
        <rect x="92" y="92" width="16" height="30" fill="url(#uw-satin)" />
        <path d="M93 85H107L108 92H92Z" fill="url(#uw-satin)" />

        <path d="M106 82C120 92 140 106 147 131" stroke="#c99a45" strokeWidth="0.7" fill="none" />
        <g className="uw-tag">
          <path d="M149 130L174 140.5V176H124V140.5Z" fill="#000" opacity="0.25" />
          <path d="M147 128L172 138.5V174H122V138.5Z" fill="#fbf2de" stroke="#b8893a" strokeWidth="0.6" strokeLinejoin="round" />
          <path d="M147 131.6L169 140.7V171H125V140.7Z" fill="none" stroke="#b8893a" strokeWidth="0.3" />
          <circle cx="147" cy="136" r="1.8" fill="#1f4a2c" />
          <text className="uw-tag-text" x="147" y="153.5" textAnchor="middle">
            One more
          </text>
          <text className="uw-tag-text" x="147" y="165.5" textAnchor="middle">
            thing…
          </text>
        </g>

        <g className="uw-bow">
          <path d="M95 84L76 128L83.5 123L88 131L104 86Z" fill="url(#uw-tail)" />
          <path d="M105 84L122 129L114.5 124.5L110 132L96 86Z" fill="url(#uw-tail)" />
          <path d="M96 88L80 125" stroke="#e0525a" strokeWidth="0.8" opacity="0.45" />
          <path d="M104 88L118 126" stroke="#e0525a" strokeWidth="0.8" opacity="0.3" />
          <g className="uw-loop uw-loop-l">
            <path d="M100 80C90 62 62 48 50 58C40 67 48 84 66 86C78 87 90 84 100 80Z" fill="url(#uw-loop)" />
            <path d="M100 80C88 70 66 62 58 66C64 75 82 80 100 80Z" fill="#5e0a10" opacity="0.55" />
            <path d="M95 73C86 62 67 54 56 60" stroke="#ff9a9a" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.55" />
          </g>
          <g className="uw-loop uw-loop-r">
            <path d="M100 80C110 62 138 48 150 58C160 67 152 84 134 86C122 87 110 84 100 80Z" fill="url(#uw-loop)" />
            <path d="M100 80C112 70 134 62 142 66C136 75 118 80 100 80Z" fill="#5e0a10" opacity="0.55" />
            <path d="M105 73C114 62 133 54 144 60" stroke="#ff9a9a" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.4" />
          </g>
          <rect x="91" y="72" width="18" height="15" rx="5.5" fill="url(#uw-satin)" />
          <path d="M95 74.5C97 78 97 82 95 85M105 74.5C103 78 103 82 105 85" stroke="#5e0a10" strokeWidth="0.6" fill="none" opacity="0.6" />
        </g>
      </g>

      {/* Wish: glints and a small star rise out of the light. */}
      <g className="uw-sparks">
        {SPARKS.map((s, i) => (
          <path key={i} className="uw-spark" d={glint(s.x, s.y, s.s)} fill={i % 3 ? "#fff3c4" : "#ffd77a"} style={{ "--sd": `${s.d}s` } as CSSProperties} />
        ))}
      </g>
      <g className="uw-star">
        <circle cx="100" cy="-30" r="34" fill="url(#uw-star-glow)" />
        <path d={glint(100, -30, 26)} fill="#fff3c4" opacity="0.55" />
        <path d={star(100, -30, 14, 5.8)} fill="url(#uw-star)" stroke="#fff6d6" strokeWidth="0.7" strokeLinejoin="round" />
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
        <>
          <div className="uw-atmos">
            <div className="uw-scrim" />
            <div className="uw-warm" />
            <div className="uw-bloom" />
            <div className="uw-cold" />
            <Snow flakes={FAR} className="uw-snow-far" />
          </div>
          <div className="uw-gift">
            <Gift />
          </div>
          <Snow flakes={NEAR} className="uw-snow-near" />
        </>
      )}
    </RitualShell>
  );
}
