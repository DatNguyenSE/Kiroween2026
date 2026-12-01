"use client";

import type { CSSProperties } from "react";
import { RITUAL } from "@/lib/config";
import { RitualShell } from "./RitualShell";
import type { RitualProps } from "./types";
import "./knock.css";

/**
 * Halloween: knock on the door RITUAL.knocks times (Requirement 41).
 * A storybook front door at dusk: a stone arch, a teal plank door with an iron ring knocker, a lit window
 * and a carved pumpkin on the step. Each knock shakes the door and puffs dust; the door's three iron studs
 * light up one by one. Wish: the door swings open on warm light and a friendly ghost with a candy basket
 * says "Trick or treat!". Dread: the door creaks open on an empty, dark hallway, the window light dies,
 * the pumpkin's candle goes out, then "Close the door".
 *
 * Drawing rules (knock.css): the scene is drawn in a 90 x 160 box, the 9:16 stage. Nothing inside the
 * visual uses an SVG `transform` attribute or a CSS transform for placement, because reduced motion resets
 * every transform under `.ritual-visual` (rituals.css). Layers are placed with left/top/width/height.
 */
export function Knock(props: RitualProps) {
  return (
    <RitualShell
      {...props}
      kind="knock"
      actionLabel="Knock on the door"
      againLabel="Close the door"
      hint="Knock three times."
      againHint="Nobody is there. Press Close the door."
      presses={RITUAL.knocks}
      sounds={{ gesture: "knock", reward: "chime", dud: "creak" }}
      announce={{
        progress: (n, of) => `Knock ${n} of ${of}.`,
        reward: "The door opens. A friendly ghost says: Trick or treat!",
        dud: "The door creaks open. The hallway is empty.",
      }}
    >
      {({ step, count }) => (
        <div className="kn-scene" data-knock={count}>
          <Backdrop />
          <div className="kn-hole" style={box(DOOR.x, DOOR.y, DOOR.w, DOOR.h)}>
            <div className="kn-door">
              <div className="kn-door-shake">
                <DoorLeaf count={count} />
              </div>
            </div>
          </div>
          <LeafAjar />
          <Porch />
          <Fireflies />
          {count > 0 && <DustPuffs key={count} />}
          <div className="kn-burst" style={box(4, 52, 82, 92)} />
          <WarmMotes />
          <DraftMotes />
          <div className="kn-ghost" style={box(GHOST.x, GHOST.y, GHOST.w, GHOST.h)}>
            <div className="kn-ghost-pop">
              <div className="kn-ghost-bob">
                <CandyGhost />
              </div>
            </div>
          </div>
          {/* The words appear only with the reward, so nothing mood-specific exists before the gesture. */}
          <div className="kn-bubble">{step === "reward" ? "Trick or treat!" : null}</div>
          <div className="kn-chill" />
        </div>
      )}
    </RitualShell>
  );
}

/* ---------- Geometry (scene units, 90 x 160) ---------- */

const W = 90;
const H = 160;
/** The doorway opening: an arch of radius 15 on a 30 wide, 59 tall opening. */
const DOOR = { x: 30, y: 63, w: 30, h: 59 } as const;
const GHOST = { x: 29, y: 71, w: 32, h: 42.7 } as const;

const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;
/** A layer placed in scene units. */
function box(x: number, y: number, w: number, h: number): CSSProperties {
  return { left: pct(x, W), top: pct(y, H), width: pct(w, W), height: pct(h, H) };
}
const r2 = (n: number) => Math.round(n * 100) / 100;

/** A point on a circle, with 0 degrees pointing right and 90 degrees up. */
function polar(cx: number, cy: number, r: number, deg: number): string {
  const a = (deg * Math.PI) / 180;
  return `${r2(cx + r * Math.cos(a))} ${r2(cy - r * Math.sin(a))}`;
}

/** A pointed leaf of length 4.8 * s from (x, y), turned by `deg`. Points are computed, not transformed. */
function leaf(x: number, y: number, s: number, deg: number): string {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const n = Math.sin(a);
  const p = (u: number, v: number) => `${r2(x + (u * c - v * n) * s)} ${r2(y + (u * n + v * c) * s)}`;
  return `M${p(0, 0)}C${p(1.2, -1.8)} ${p(3.4, -1.8)} ${p(4.8, 0)}C${p(3.4, 1.8)} ${p(1.2, 1.8)} ${p(0, 0)}Z`;
}

/** The arch: nine stones around the doorway, the keystone taller. */
const ARCH = { cx: 45, cy: 78, rIn: 15, rOut: 20.6 };
const STONE_FILLS = ["#857799", "#76698f", "#8c80a3", "#6f6389"];
const STONES = Array.from({ length: 9 }, (_, i) => {
  const gap = 0.7;
  const a1 = 180 - i * 20 - (i === 0 ? 0 : gap / 2);
  const a2 = 180 - (i + 1) * 20 + (i === 8 ? 0 : gap / 2);
  const out = i === 4 ? 23.2 : ARCH.rOut;
  const { cx, cy, rIn } = ARCH;
  return {
    d: `M${polar(cx, cy, rIn, a1)}A${rIn} ${rIn} 0 0 1 ${polar(cx, cy, rIn, a2)}L${polar(cx, cy, out, a2)}A${out} ${out} 0 0 0 ${polar(cx, cy, out, a1)}Z`,
    fill: i === 4 ? "#958aab" : STONE_FILLS[i % STONE_FILLS.length],
  };
});
/** Long and short quoins down both sides of the doorway, from the arch spring to the step. */
const JAMBS = (() => {
  let y = 78;
  return [8, 6, 8, 6, 8, 8].map((h, i) => {
    const b = { y, h: h - 0.6, long: i % 2 === 0, fill: STONE_FILLS[(i + 1) % STONE_FILLS.length] };
    y += h;
    return b;
  });
})();

/** Scallops hanging along the underside of the barge board, both slopes. */
const SCALLOPS: Array<[number, number]> = Array.from({ length: 18 }, (_, i) => {
  const d = 1.4 + i * 2.7;
  return [
    [r2(45 - d), r2(15.2 + d * (42 / 55) + 0.15)],
    [r2(45 + d), r2(15.2 + d * (42 / 55) + 0.15)],
  ] as Array<[number, number]>;
}).flat();

const STARS: Array<[number, number, number]> = [
  [5, 9, 0.5],
  [12, 25, 0.38],
  [19, 5, 0.6],
  [28, 14, 0.34],
  [35, 3.5, 0.45],
  [54, 4, 0.5],
  [60, 12, 0.32],
  [85, 6, 0.45],
  [87, 31, 0.36],
  [4, 33, 0.32],
  [44, 1.6, 0.3],
];

const IVY: Array<[number, number, number, number]> = [
  [88.2, 128, 1.05, 200],
  [87.2, 119, 1, -25],
  [88.4, 110, 1.05, 195],
  [86.2, 100, 0.95, -35],
  [85.4, 90, 1, 205],
  [86, 80, 0.95, -25],
  [85.2, 70, 0.9, 200],
  [84.6, 61.5, 0.8, -45],
];

const FALLEN: Array<[number, number, number, number, string]> = [
  [9, 135.4, 0.9, -15, "#c4562a"],
  [14, 136.8, 0.8, 30, "#d98a3a"],
  [19, 135, 0.7, 170, "#9a3a1c"],
  [26, 126.8, 0.6, 10, "#c4562a"],
  [56, 131.6, 0.55, 200, "#d98a3a"],
];

/* ---------- Layers ---------- */

/** Sky, moon, house front, the lit window and the doorway interiors (both drawn, shown by step). */
function Backdrop() {
  return (
    <svg className="kn-layer" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="kn-sky" x1="0" y1="0" x2="0" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1d1240" />
          <stop offset="0.42" stopColor="#3b2363" />
          <stop offset="0.78" stopColor="#74407a" />
          <stop offset="1" stopColor="#c8704e" />
        </linearGradient>
        <radialGradient id="kn-moon-halo" cx="73" cy="17" r="17" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff1c4" stopOpacity="0.5" />
          <stop offset="0.45" stopColor="#fff1c4" stopOpacity="0.12" />
          <stop offset="1" stopColor="#fff1c4" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="kn-wall" x1="0" y1="20" x2="0" y2="136" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#3f3062" />
          <stop offset="0.5" stopColor="#4b3a6e" />
          <stop offset="1" stopColor="#33264f" />
        </linearGradient>
        <radialGradient id="kn-glass" cx="14.5" cy="86" r="13" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff0b8" />
          <stop offset="0.45" stopColor="#ffc865" />
          <stop offset="1" stopColor="#e3823a" />
        </radialGradient>
        <radialGradient id="kn-attic" cx="45" cy="33" r="5" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffe8a6" />
          <stop offset="1" stopColor="#e9973f" />
        </radialGradient>
        <radialGradient id="kn-pool" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffb45a" stopOpacity="0.42" />
          <stop offset="1" stopColor="#ffb45a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="kn-room" cx="45" cy="94" r="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff6d2" />
          <stop offset="0.35" stopColor="#ffd98a" />
          <stop offset="1" stopColor="#e88f3e" />
        </radialGradient>
        <radialGradient id="kn-far" cx="45" cy="96" r="16" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#6b7ab4" stopOpacity="0.3" />
          <stop offset="1" stopColor="#5b6a9e" stopOpacity="0" />
        </radialGradient>
        <clipPath id="kn-wall-clip">
          <path d="M45 15L94 52V140H-4V52Z" />
        </clipPath>
        <clipPath id="kn-door-clip">
          <path d="M30 122V78A15 15 0 0 1 60 78V122Z" />
        </clipPath>
      </defs>

      {/* dusk sky, stars and a full moon over the roof */}
      <rect x="-10" y="-10" width="110" height="180" fill="url(#kn-sky)" />
      {STARS.map(([x, y, r], i) => (
        <circle key={i} className={i % 3 === 0 ? "kn-twinkle" : undefined} cx={x} cy={y} r={r} fill="#fff4d6" opacity="0.85" style={{ animationDelay: `${-i * 0.7}s` }} />
      ))}
      <circle className="kn-moon-halo" cx="73" cy="17" r="17" fill="url(#kn-moon-halo)" />
      <circle cx="73" cy="17" r="7.2" fill="#fff0c6" />
      <circle cx="70.6" cy="15.4" r="1.5" fill="#f1dca6" opacity="0.7" />
      <circle cx="75.4" cy="19.6" r="1.1" fill="#f1dca6" opacity="0.6" />
      <circle cx="74.6" cy="14" r="0.7" fill="#f1dca6" opacity="0.6" />
      <path d="M58 21.5c4-1.6 9-1.2 13 .4 3-1 7-.8 10 .8-5 1.4-17 1.6-23-1.2Z" fill="#7d4f88" opacity="0.55" />
      {/* a small bat crossing the moon */}
      <svg x="66.8" y="10.4" width="6" height="2.6" viewBox="-9 -2 18 7.4" overflow="visible">
        <path
          d="M0 0c-1.4-1.6-3.6-2-5.6-1.4 1 .6 1.4 1.6 1.2 2.6-1.4-.6-3-.4-4.2.4 1.6.2 2.8 1 3.4 2.2C-3.6 2.6-1.4 2.8 0 4c1.4-1.2 3.6-1.4 5.2-.2.6-1.2 1.8-2 3.4-2.2-1.2-.8-2.8-1-4.2-.4-.2-1 .2-2 1.2-2.6C3.6-2 1.4-1.6 0 0Z"
          fill="#24163c"
        />
      </svg>

      {/* a brick chimney behind the left slope */}
      <path d="M14.6 31V19.6h7.6V27Z" fill="#3a2540" />
      <path d="M14.6 31V19.6h1.4V30Z" fill="#4c3354" />
      <path d="M14.6 22.2h7.6M14.6 24.8h7.6M14.6 27.4h4.6M18.4 19.6v2.6M16.4 22.2v2.6M20.2 22.2v2.6M18.4 24.8v2.6" stroke="#25152d" strokeWidth="0.35" />
      <rect x="13.6" y="17.8" width="9.6" height="2.4" rx="0.5" fill="#2b1b36" />
      <path d="M13.8 18.2h9.2" stroke="#4c3354" strokeWidth="0.35" />

      {/* the house front: clapboard siding under a gable */}
      <path d="M45 15L94 52V140H-4V52Z" fill="url(#kn-wall)" />
      <g clipPath="url(#kn-wall-clip)">
        {Array.from({ length: 30 }, (_, i) => {
          const y = 20 + i * 4.1;
          return (
            <g key={i}>
              <path d={`M-4 ${r2(y)}H94`} stroke="#2c2048" strokeWidth="0.45" />
              <path d={`M-4 ${r2(y + 0.5)}H94`} stroke="#5b4985" strokeWidth="0.3" opacity="0.55" />
            </g>
          );
        })}
      </g>
      {/* the roof: two dark slopes with a lighter edge, and the shadow under the eaves */}
      <path d="M45 15.5L94 52.5V57L45 21.4L-4 57V52.5Z" fill="#20133a" opacity="0.55" />
      <path d="M45 7.6L100 50V55.4L45 13.4L-10 55.4V50Z" fill="#22153a" />
      <path d="M45 7.6L100 50M45 7.6L-10 50" stroke="#46336a" strokeWidth="0.7" />
      {/* a scalloped barge board under the eaves, storybook trim with little round holes */}
      <path d="M45 13.4L100 55.4V57.2L45 15.2L-10 57.2V55.4Z" fill="#3b2b5e" />
      {SCALLOPS.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="1.05" fill="#3b2b5e" />
          <circle cx={x} cy={y + 0.1} r="0.32" fill="#170d2b" />
        </g>
      ))}

      {/* warm light pooling on the wall around the windows and the pumpkin */}
      <g className="kn-warmth">
        <ellipse cx="14.5" cy="88" rx="21" ry="24" fill="url(#kn-pool)" />
        <ellipse cx="75" cy="124" rx="19" ry="16" fill="url(#kn-pool)" />
        <ellipse cx="45" cy="33" rx="10" ry="10" fill="url(#kn-pool)" />
      </g>

      {/* the attic window */}
      <circle cx="45" cy="33" r="4.4" fill="#1a1230" />
      <circle className="kn-lit" cx="45" cy="33" r="4.4" fill="url(#kn-attic)" />
      <path d="M45 28.6v8.8M40.6 33h8.8" stroke="#24173a" strokeWidth="0.7" />
      <circle cx="45" cy="33" r="4.4" fill="none" stroke="#24173a" strokeWidth="1.3" />

      {/* the side window: glass, curtains, frame, a window box with two little gourds */}
      <path d="M6 98V80.5A8.5 8.5 0 0 1 23 80.5V98Z" fill="#1a1430" />
      <path className="kn-lit" d="M6 98V80.5A8.5 8.5 0 0 1 23 80.5V98Z" fill="url(#kn-glass)" />
      <path d="M6.4 79.6C8 84 8.2 90 7.2 98H10.2C10.6 92 9.6 86 8.4 80.6Z" fill="#7d2a4c" />
      <path d="M22.6 79.6C21 84 20.8 90 21.8 98H18.8C18.4 92 19.4 86 20.6 80.6Z" fill="#7d2a4c" />
      <path d="M7.4 74.6C9 73 11.4 72.2 14.5 72.1 17.6 72.2 20 73 21.6 74.6 19 76 10 76 7.4 74.6Z" fill="#8f3558" />
      <path d="M14.5 72v26M6 86.4h17" stroke="#2a1d40" strokeWidth="0.9" />
      <path d="M6 98V80.5A8.5 8.5 0 0 1 23 80.5V98Z" fill="none" stroke="#2a1d40" strokeWidth="1.5" />
      <rect x="4.4" y="97.6" width="20.2" height="1.9" rx="0.4" fill="#2a1d40" />
      <ellipse cx="10.4" cy="100" rx="2.2" ry="1.8" fill="#e8742a" />
      <ellipse cx="16.6" cy="100.3" rx="1.8" ry="1.5" fill="#d9661f" />
      <path d="M10.4 98.3v-1M16.6 98.9v-.9" stroke="#4a6b2a" strokeWidth="0.6" strokeLinecap="round" />
      <rect x="5" y="100.6" width="19" height="4.2" rx="0.5" fill="#3b2a24" />
      <path d="M5 102.7h19" stroke="#2a1c18" strokeWidth="0.3" />
      <path d="M7 104.6c-.4 2-.2 3.6.6 5M21.4 104.6c.6 1.8.4 3.4-.4 4.8" stroke="#2e4b3a" strokeWidth="0.6" fill="none" />

      {/* the doorway, seen when the door opens */}
      <path d="M30 122V78A15 15 0 0 1 60 78V122Z" fill="#100a1a" />
      <g clipPath="url(#kn-door-clip)">
        <g className="kn-room-warm">
          <rect x="30" y="62" width="30" height="61" fill="url(#kn-room)" />
          <path d="M30 122L39.4 104H50.6L60 122Z" fill="#c9793a" opacity="0.75" />
          <path d="M37 122L41.6 104H48.4L53 122Z" fill="#a8323f" opacity="0.8" />
          <path d="M39.4 104H50.6V85.6H39.4Z" fill="#fff2c4" opacity="0.6" />
        </g>
        <g className="kn-room-dark">
          <rect x="30" y="62" width="30" height="61" fill="#07050c" />
          {/* the far wall, and a darker doorway at the end of the hall */}
          <path d="M39.4 84H50.6V104H39.4Z" fill="#1b1832" />
          <path d="M42.4 89.4H47.6V104H42.4Z" fill="#050309" />
          <path d="M30 122L39.4 104H50.6L60 122Z" fill="#100c19" />
          <path d="M33.4 122L40.6 104M37.6 122L42.2 104M41.8 122L43.7 104M48.2 122L46.3 104M52.4 122L47.8 104M56.6 122L49.4 104" stroke="#25203a" strokeWidth="0.35" />
          <path d="M40.6 122L42.6 104H47.4L49.4 122Z" fill="#26121e" opacity="0.85" />
          <path d="M30 64L39.4 84V104L30 122Z" fill="#0d0a17" />
          <path d="M60 64L50.6 84V104L60 122Z" fill="#0b0814" />
          {/* wainscot rails running away down both walls */}
          <path d="M30 104.4L39.4 97.4M60 104.4L50.6 97.4" stroke="#221c34" strokeWidth="0.4" />
          {/* a crooked frame on the left wall, nothing in it */}
          <path d="M32.2 87.6L36.6 89.6 36.4 95.6 32 93.8Z" fill="none" stroke="#2f2848" strokeWidth="0.45" />
          <rect x="30" y="62" width="30" height="61" fill="url(#kn-far)" />
        </g>
      </g>
    </svg>
  );
}

/** The door leaf in its own 30 x 59 box: teal planks, strap hinges, a porthole, the knocker and three studs. */
function DoorLeaf({ count }: { count: number }) {
  return (
    <svg className="kn-layer" viewBox="0 0 30 59" preserveAspectRatio="none">
      <defs>
        <linearGradient id="kn-wood" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#24504b" />
          <stop offset="0.5" stopColor="#30665e" />
          <stop offset="1" stopColor="#214743" />
        </linearGradient>
        <radialGradient id="kn-port" cx="15" cy="11" r="4.4" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff0b8" />
          <stop offset="1" stopColor="#f0a24a" />
        </radialGradient>
        <radialGradient id="kn-stud-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffe6a0" />
          <stop offset="0.5" stopColor="#ffc35a" />
          <stop offset="1" stopColor="#ffc35a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M0 59V15A15 15 0 0 1 30 15V59Z" fill="url(#kn-wood)" />
      {/* planks with a bevel and a little grain */}
      {[6, 12, 18, 24].map((x) => (
        <g key={x}>
          <path d={`M${x} 0V59`} stroke="#173532" strokeWidth="0.55" />
          <path d={`M${x + 0.45} 0V59`} stroke="#3f7a70" strokeWidth="0.3" opacity="0.6" />
        </g>
      ))}
      {[3, 9, 15, 21, 27].map((x, i) => (
        <path key={x} d={`M${x - 0.8} ${8 + i * 3}c.6 6 -.6 12 .2 18s-.4 12 .4 22`} stroke="#1c3f3b" strokeWidth="0.25" fill="none" opacity="0.55" />
      ))}
      {/* a frame moulding just inside the arch */}
      <path d="M1.4 59V15A13.6 13.6 0 0 1 28.6 15V59" fill="none" stroke="#1a3b37" strokeWidth="0.7" />
      {/* strap hinges with curled ends and rivets */}
      {[19.5, 46.5].map((y) => (
        <g key={y}>
          <path d={`M0 ${y}H19.6c1.4 0 2.2 .9 2.2 1.9s-.8 1.9-2.2 1.9H0Z`} fill="#231a2c" />
          <path d={`M0 ${y + 0.4}H19.4`} stroke="#5a4c68" strokeWidth="0.3" />
          {[3, 8.5, 14].map((x) => (
            <circle key={x} cx={x} cy={y + 1.9} r="0.55" fill="#4d4058" />
          ))}
        </g>
      ))}
      {/* the porthole */}
      <circle cx="15" cy="11" r="4.2" fill="#14102a" />
      <circle className="kn-lit" cx="15" cy="11" r="4.2" fill="url(#kn-port)" />
      <path d="M15 6.8v8.4M10.8 11h8.4" stroke="#231a2c" strokeWidth="0.6" />
      <circle cx="15" cy="11" r="4.2" fill="none" stroke="#231a2c" strokeWidth="1.2" />
      {/* the knocker: a rosette, an iron ring that sways and glints, and the strike plate */}
      <circle cx="15" cy="37.2" r="1.05" fill="#231a2c" />
      <circle cx="14.7" cy="36.9" r="0.35" fill="#6a5a78" />
      <g className="kn-ring">
        <circle cx="15" cy="31.9" r="3.8" fill="none" stroke="#1d1524" strokeWidth="1.5" />
        <circle cx="15" cy="31.9" r="3.8" fill="none" stroke="#6d5e7d" strokeWidth="0.45" strokeDasharray="5 19" strokeDashoffset="-13" />
        <circle className="kn-glint" cx="15" cy="31.9" r="3.8" fill="none" stroke="#fff1c8" strokeWidth="0.7" strokeLinecap="round" />
      </g>
      <circle cx="15" cy="27.2" r="2.2" fill="#231a2c" />
      <circle cx="15" cy="27.2" r="1.3" fill="#3a2e46" />
      <circle cx="14.6" cy="26.8" r="0.45" fill="#8a7a9a" />
      <path className="kn-spark" d="M18.8 27.2l.35 1.1 1.1.35-1.1.35-.35 1.1-.35-1.1-1.1-.35 1.1-.35Z" fill="#fff6d8" />
      {/* the latch on the right */}
      <rect x="24.2" y="31.6" width="2.4" height="5.2" rx="0.5" fill="#231a2c" />
      <path d="M25.4 33.6v1.6" stroke="#0e0a14" strokeWidth="0.6" strokeLinecap="round" />
      {/* three iron studs: one lights up for each knock */}
      {[9, 15, 21].map((x, i) => (
        <g key={x}>
          <circle cx={x} cy="42.4" r="1.25" fill="#231a2c" />
          <circle cx={x - 0.35} cy="42.05" r="0.4" fill="#6a5a78" />
          <g className={`kn-stud${i < count ? " on" : ""}`}>
            <circle cx={x} cy="42.4" r="3.8" fill="url(#kn-stud-glow)" />
            <circle cx={x} cy="42.4" r="1.35" fill="#ffd77a" />
            <circle cx={x - 0.4} cy="42" r="0.45" fill="#fffbe6" />
          </g>
        </g>
      ))}
      {/* a kick plate and the shade the door takes as it swings into the house */}
      <rect x="0" y="54" width="30" height="5" fill="#1a3a36" />
      <path d="M0 54.2H30" stroke="#3f7a70" strokeWidth="0.3" opacity="0.6" />
      <path className="kn-door-shade" d="M0 59V15A15 15 0 0 1 30 15V59Z" fill="#05030a" />
    </svg>
  );
}

/** Reduced motion only: the door seen already open, a narrow leaf against the hinge side. */
function LeafAjar() {
  return (
    <svg className="kn-layer kn-leaf-ajar" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice">
      <path d="M30 66.6Q32.4 64.6 36.6 69.4V116.6L30 122Z" fill="#1d3f3b" />
      <path d="M36.6 69.4V116.6" stroke="#3f7a70" strokeWidth="0.4" />
    </svg>
  );
}

/** The stone arch and quoins, the steps, the porch, the ivy and the carved pumpkin. */
function Porch() {
  return (
    <svg className="kn-layer" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="kn-porch" x1="0" y1="134" x2="0" y2="160" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2b2042" />
          <stop offset="1" stopColor="#120b20" />
        </linearGradient>
        <linearGradient id="kn-spill" x1="0" y1="122" x2="0" y2="150" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffd88a" stopOpacity="0.5" />
          <stop offset="0.5" stopColor="#ffd88a" stopOpacity="0.14" />
          <stop offset="1" stopColor="#ffd88a" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="kn-pool-step" cx="0.5" cy="0.3" r="0.6">
          <stop offset="0" stopColor="#ffd88a" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffd88a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="kn-flame" cx="75" cy="125" r="8" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff4bc" />
          <stop offset="0.5" stopColor="#ffc24a" />
          <stop offset="1" stopColor="#ee7a1e" />
        </radialGradient>
        <radialGradient id="kn-vignette" cx="0.5" cy="0.56" r="0.72">
          <stop offset="0.55" stopColor="#0c0618" stopOpacity="0" />
          <stop offset="1" stopColor="#0c0618" stopOpacity="0.6" />
        </radialGradient>
      </defs>

      {/* the ivy climbing the right side */}
      <path d="M91 140C86 122 90 106 85.6 92 82.4 82 87.4 70 84.2 57" stroke="#22382c" strokeWidth="0.7" fill="none" />
      {IVY.map(([x, y, s, a], i) => (
        <path key={i} d={leaf(x, y, s, a)} fill={i % 2 ? "#33573f" : "#2a4836"} />
      ))}

      {/* the arch stones and the quoins */}
      <path d="M24.4 122V78A20.6 20.6 0 0 1 65.6 78V122H60V78A15 15 0 0 0 30 78V122Z" fill="#2a2140" />
      {STONES.map((s, i) => (
        <path key={i} d={s.d} fill={s.fill} />
      ))}
      <path d="M30.4 78A14.6 14.6 0 0 1 59.6 78" fill="none" stroke="#21183a" strokeWidth="0.8" />
      <path d="M26 72.6A20 20 0 0 1 40 58.4" fill="none" stroke="#b2a7c6" strokeWidth="0.35" opacity="0.6" />
      {JAMBS.map((b) => (
        <g key={b.y}>
          <rect x={b.long ? 23.2 : 24.8} y={b.y} width={b.long ? 6.8 : 5.2} height={b.h} rx="0.4" fill={b.fill} />
          <rect x="60" y={b.y} width={b.long ? 6.8 : 5.2} height={b.h} rx="0.4" fill={b.fill} />
          <path d={`M${b.long ? 23.6 : 25.2} ${b.y + 0.4}H29.6M60.4 ${b.y + 0.4}H${b.long ? 66.4 : 64.8}`} stroke="#b2a7c6" strokeWidth="0.3" opacity="0.5" />
        </g>
      ))}
      <path d="M30 78V122M60 78V122" stroke="#21183a" strokeWidth="0.8" />

      {/* porch and two stone steps */}
      <rect x="-4" y="134" width="98" height="30" fill="url(#kn-porch)" />
      <path d="M-4 141.6L20 140.4 38 142 62 140.6 94 142M14 140.6L10 152M50 141.4L54 154M76 141L80 150" stroke="#1a1229" strokeWidth="0.45" fill="none" />
      <path d="M15.6 129.4H74.4V134.6H15.6Z" fill="#4b3e68" />
      <path d="M17 127.6H73L74.4 129.4H15.6Z" fill="#7a6c94" />
      <path d="M22.4 123.6H67.6V127.6H22.4Z" fill="#5d4f7c" />
      <path d="M23.4 122H66.6L67.6 123.6H22.4Z" fill="#85779e" />
      <path d="M33 131.4l1.6 2.2M58.4 125l-1 1.8" stroke="#33274f" strokeWidth="0.35" />
      <circle cx="20" cy="133.6" r="0.6" fill="#3d5a43" />
      <circle cx="21.2" cy="133.9" r="0.4" fill="#3d5a43" />
      <g className="kn-spill">
        <path d="M30 122H60L74 150H16Z" fill="url(#kn-spill)" />
        <ellipse cx="45" cy="128" rx="30" ry="11" fill="url(#kn-pool-step)" />
      </g>
      {FALLEN.map(([x, y, s, a, c], i) => (
        <path key={i} d={leaf(x, y, s, a)} fill={c} />
      ))}

      {/* the carved pumpkin, smiling, a candle inside */}
      <g className="kn-pumpkin">
        <ellipse cx="75" cy="134.6" rx="12" ry="1.8" fill="#0e0718" opacity="0.6" />
        <path d="M75.4 117.8c-.5-2.4.3-4.4 2.4-5.4l.9 1.3c-1.5 1-1.9 2.4-1.4 4.2Z" fill="#4a6b2a" />
        <path d="M77.4 113.6c2.2-1.6 4.6-1 5 .8.3 1.4-1.2 2.2-2 1.4" stroke="#5b7f34" strokeWidth="0.5" fill="none" strokeLinecap="round" />
        <ellipse cx="69" cy="126" rx="6" ry="7.7" fill="#d9661f" />
        <ellipse cx="81" cy="126" rx="6" ry="7.7" fill="#d9661f" />
        <ellipse cx="72" cy="126" rx="5.8" ry="8.3" fill="#ea7a2c" />
        <ellipse cx="78" cy="126" rx="5.8" ry="8.3" fill="#ea7a2c" />
        <ellipse cx="75" cy="126" rx="5.4" ry="8.7" fill="#f38b38" />
        <path d="M72 118.2c-2 4-2 11.6 0 15.6M78 118.2c2 4 2 11.6 0 15.6M66.6 120.4c-1.6 3.4-1.6 7.8 0 11.2M83.4 120.4c1.6 3.4 1.6 7.8 0 11.2" stroke="#c4561a" strokeWidth="0.4" fill="none" opacity="0.7" />
        <ellipse cx="71.6" cy="120.6" rx="1.4" ry="2.4" fill="#fff" opacity="0.16" />
        {/* carved holes: dark when the candle is out, lit by the candle otherwise */}
        <g fill="#2a0e04">
          <path d="M68.6 123.6L71.6 119.5 73.8 123.8Z" />
          <path d="M76.2 123.8L78.4 119.5 81.4 123.6Z" />
          <path d="M74.1 126.1L75 124.6 75.9 126.1Z" />
          <path d="M67.6 127C70.4 132.6 79.6 132.6 82.4 127 78.2 129.2 71.8 129.2 67.6 127Z" />
        </g>
        <g className="kn-candle" fill="url(#kn-flame)">
          <path d="M68.6 123.6L71.6 119.5 73.8 123.8Z" />
          <path d="M76.2 123.8L78.4 119.5 81.4 123.6Z" />
          <path d="M74.1 126.1L75 124.6 75.9 126.1Z" />
          <path d="M67.6 127C70.4 132.6 79.6 132.6 82.4 127 78.2 129.2 71.8 129.2 67.6 127Z" />
        </g>
        <path d="M76.2 128.7h1.7v1.5h-1.7Z" fill="#f38b38" />
        <path d="M71.4 128.5h1.5v1.3h-1.5Z" fill="#f38b38" />
        {/* Dread: without its candle the pumpkin sinks into the dark */}
        <path className="kn-pumpkin-shade" d="M63 126C63 120 67 117.4 75 117.4S87 120 87 126 83 134.6 75 134.6 63 132 63 126Z" fill="#150a1e" />
      </g>
      <path className="kn-smoke" d="M75.6 112.6c-1.8-2.4 1.6-4.2-.2-6.8-1.5-2.2 1.3-3.8-.1-6.4" stroke="#c9bcd8" strokeWidth="0.7" fill="none" strokeLinecap="round" pathLength="16" />

      <rect x="-4" y="-4" width="98" height="168" fill="url(#kn-vignette)" />
    </svg>
  );
}

/** Slow fireflies by the window and the pumpkin. Fixed, so every render matches. */
const FLIES: Array<[number, number, number, number]> = [
  [11, 113, 7.2, 0],
  [25, 105, 8.4, -2.4],
  [64, 109, 7.8, -4.1],
  [83, 99, 9, -1.3],
  [56, 136, 8.1, -5.6],
];
function Fireflies() {
  return (
    <div className="kn-flies">
      {FLIES.map(([x, y, dur, delay], i) => (
        <i key={i} style={{ ...box(x, y, 1.4, 1.4), animationDuration: `${dur}s, ${r2(dur * 0.45)}s`, animationDelay: `${delay}s` }} />
      ))}
    </div>
  );
}

/** Dust shaken loose by one knock: it sifts from the arch and puffs out under the door. Remounted per knock. */
const PUFFS: Array<[number, number, number, string, string, number]> = [
  [35.4, 58.6, 3, "-30%", "170%", 0],
  [43.6, 55.4, 3.4, "0%", "190%", 0.05],
  [52.6, 58.6, 3, "35%", "165%", 0.02],
  [29.4, 117.6, 4.6, "-120%", "-40%", 0],
  [56, 117.6, 4.6, "120%", "-40%", 0.03],
  [38, 119.4, 3.6, "-60%", "-85%", 0.05],
  [48.4, 119.4, 3.6, "60%", "-85%", 0.02],
];
function DustPuffs() {
  return (
    <div className="kn-dust">
      {PUFFS.map(([x, y, s, dx, dy, delay], i) => (
        <i key={i} style={{ ...box(x, y, s, s), ["--dx" as string]: dx, ["--dy" as string]: dy, animationDelay: `${r2(0.08 + delay)}s` }} />
      ))}
    </div>
  );
}

/** Wish: warm motes drifting up out of the open door. */
function WarmMotes() {
  return (
    <div className="kn-motes">
      {[34, 38, 42, 46, 50, 54, 57].map((x, i) => (
        <i key={x} style={{ ...box(x, 104 + ((i * 7) % 14), 1.2, 1.2), animationDelay: `${r2(0.9 + i * 0.27)}s` }} />
      ))}
    </div>
  );
}

/** Dread: a few specks of dust drifting out of the dark hallway on a cold draft. */
function DraftMotes() {
  return (
    <div className="kn-draft">
      {[36, 41, 47, 53].map((x, i) => (
        <i key={x} style={{ ...box(x, 92 + i * 6, 0.9, 0.9), animationDelay: `${r2(0.4 + i * 1.1)}s` }} />
      ))}
    </div>
  );
}

/** The friendly ghost holding a jack-o'-lantern candy pail, drawn in a 30 x 40 box. */
function CandyGhost() {
  return (
    <svg className="kn-layer" viewBox="0 0 30 40">
      <defs>
        <radialGradient id="kn-ghost-halo" cx="0.5" cy="0.45" r="0.5">
          <stop offset="0" stopColor="#fffbe8" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fffbe8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="kn-sheet" x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.65" stopColor="#f7f3fb" />
          <stop offset="1" stopColor="#e2d9ee" />
        </linearGradient>
      </defs>
      <ellipse cx="15" cy="18" rx="15" ry="18" fill="url(#kn-ghost-halo)" />
      <path
        d="M15 3C8.6 3 5 8.6 5 16V32.4C6.2 31.4 7.4 31.4 8.4 32.6 9.5 33.9 10.8 33.9 11.8 32.6 12.8 31.3 14.2 31.3 15.2 32.6 16.2 33.9 17.6 33.9 18.6 32.6 19.6 31.3 21 31.3 22 32.6 23 33.6 24.2 33.4 25 32.4V16C25 8.6 21.4 3 15 3Z"
        fill="url(#kn-sheet)"
        stroke="#d6cde4"
        strokeWidth="0.45"
      />
      <ellipse cx="11.6" cy="13.6" rx="1.6" ry="2.1" fill="#3a2a4a" />
      <ellipse cx="18.4" cy="13.6" rx="1.6" ry="2.1" fill="#3a2a4a" />
      <circle cx="11.1" cy="12.8" r="0.55" fill="#fff" />
      <circle cx="17.9" cy="12.8" r="0.55" fill="#fff" />
      <path d="M13 17.2Q15 20.8 17 17.2Q15 18 13 17.2Z" fill="#3a2a4a" />
      <path d="M14 18.6Q15 19.7 16 18.6Q15 18.9 14 18.6Z" fill="#f08aa6" />
      <circle cx="9.2" cy="16.4" r="1.5" fill="#f6b3c6" opacity="0.85" />
      <circle cx="20.8" cy="16.4" r="1.5" fill="#f6b3c6" opacity="0.85" />
      {/* the candy pail: candy on top, the handle, the pumpkin body with a little face */}
      <path d="M10 25.2C10.4 20.4 19.6 20.4 20 25.2" stroke="#2a1d3a" strokeWidth="0.75" fill="none" />
      <path d="M17.4 24l1.4-3.4" stroke="#fffaf0" strokeWidth="0.5" strokeLinecap="round" />
      <circle cx="19" cy="20.2" r="1.5" fill="#ff5d73" />
      <path d="M19 19.4a.8.8 0 1 1-.7 1.2" stroke="#fff" strokeWidth="0.38" fill="none" />
      <circle cx="12.3" cy="23.9" r="1.5" fill="#ff8fb1" />
      <path d="M10.4 23.9l-1-.8v1.6ZM14.2 23.9l1-.8v1.6Z" fill="#ff8fb1" />
      <circle cx="16.7" cy="24.2" r="1.35" fill="#5ad1c4" />
      <circle cx="14.7" cy="23.2" r="1.3" fill="#ffd166" />
      <circle cx="14.3" cy="22.8" r="0.4" fill="#fff" opacity="0.7" />
      <ellipse cx="12" cy="29.6" rx="3.4" ry="4.2" fill="#e2702a" />
      <ellipse cx="18" cy="29.6" rx="3.4" ry="4.2" fill="#e2702a" />
      <ellipse cx="15" cy="29.6" rx="3.5" ry="4.5" fill="#f28a36" />
      <ellipse cx="15" cy="25.5" rx="5.4" ry="1.2" fill="#c95e1c" />
      <ellipse cx="15" cy="25.4" rx="4.6" ry="0.8" fill="#5a2a0a" />
      <path d="M12.6 28.6L13.6 27 14.4 28.7ZM15.6 28.7L16.4 27 17.4 28.6Z" fill="#5a2a0a" />
      <path d="M12.6 30.4Q15 32.8 17.4 30.4Q15 31.3 12.6 30.4Z" fill="#5a2a0a" />
      {/* two little arms holding the handle */}
      <path d="M5.4 19.4C3.4 21 3.4 24.6 6.4 25.8 8.2 26.4 9.8 25.6 10.6 24.4 8.6 23.8 7.2 22 6.8 19.6Z" fill="#fdfbff" stroke="#d6cde4" strokeWidth="0.4" />
      <path d="M24.6 19.4C26.6 21 26.6 24.6 23.6 25.8 21.8 26.4 20.2 25.6 19.4 24.4 21.4 23.8 22.8 22 23.2 19.6Z" fill="#f1ecf7" stroke="#d6cde4" strokeWidth="0.4" />
    </svg>
  );
}
