"use client";

import { Confetti } from "./Confetti";
import { RitualShell } from "./RitualShell";
import type { RitualProps } from "./types";
import "./popper.css";

/**
 * Congrats (and "Something else"): pull the party popper string down, or press the button (Requirement 41).
 * The glossy popper sits low over the last frame of the greeting footage ("Sparkler toast",
 * public/templates/congrats-greeting.mp4), in the rose, champagne and gold of that frame, with a warm contact
 * shadow and a champagne halo so it reads on video. The pull string stretches with the
 * pointer and springs back if released short; a tap or Enter pulls it for you.
 * Wish: a burst of confetti and streamers, a warm glow, then it settles.
 * Dread: the popper only fizzles ("pfft"), one limp streamer droops over the rim, the light turns cold and
 * the frame darkens, then "Pull it again" holds the breath before the scare.
 */
export function Popper(props: RitualProps) {
  const { reduced } = props;
  return (
    <RitualShell
      {...props}
      kind="popper"
      actionLabel="Pull the popper"
      againLabel="Pull it again"
      hint="Pull the string down, or press the button."
      againHint="It only fizzled. Press Pull it again."
      drag="down"
      // The completing Dread gesture skips the bright pop and plays only the fizzle.
      sounds={{ gesture: "pop", reward: "chime", dud: "fizzle", dudOnly: true }}
      announce={{ reward: "Pop! Confetti everywhere.", dud: "The popper fizzles. Pfft." }}
    >
      {({ step }) => {
        const fizzled = step === "dud" || step === "again";
        return (
          <div className={`pop-scene pop-${step}`}>
            {/* Large soft layers that reach past the little popper to tint the whole frame. */}
            <div className="pop-glow" />
            <div className="pop-cold" />

            <div className="pop-body">
              <PopperCone />
              {/* The pull string hangs from the cone tip toward the button and grows with the drag. */}
              <div className="pop-string">
                <span className="pop-knot" />
                <span className="pop-line" />
                <span className="pop-tassel" />
              </div>
              {fizzled && <LimpStreamer />}
            </div>

            {step === "reward" && <Confetti reduced={reduced} />}
          </div>
        );
      }}
    </RitualShell>
  );
}

const ROSE = "#b4505c";
const CHAMPAGNE = "#e8cf9f";
const PIN = "#d9a441";

/** A vertical band (x, width) rotated by 26 degrees about (50, 40), as polygon points. */
function slanted(x: number, w: number): string {
  const a = (26 * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const rot = (px: number, py: number) => {
    const dx = px - 50;
    const dy = py - 40;
    return `${(50 + dx * c - dy * s).toFixed(2)},${(40 + dx * s + dy * c).toFixed(2)}`;
  };
  return [rot(x, 4), rot(x + w, 4), rot(x + w, 94), rot(x, 94)].join(" ");
}

const STRIPES: ReadonlyArray<{ points: string; fill: string }> = [
  ...[
    [-20, 10, ROSE],
    [-4, 8, CHAMPAGNE],
    [10, 10, ROSE],
    [26, 8, CHAMPAGNE],
    [42, 10, ROSE],
    [58, 8, CHAMPAGNE],
    [74, 10, ROSE],
  ].map(([x, w, fill]) => ({ points: slanted(x as number, w as number), fill: fill as string })),
  ...[-10, 6, 20, 36, 52, 68].map((x) => ({ points: slanted(x, 2), fill: PIN })),
];

/** The glossy striped cone with a crimped foil mouth. Flat stationery art, in the style of the card art. */
function PopperCone() {
  return (
    <svg className="pop-art" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <linearGradient id="pop-foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset="0.35" stopColor="#e8b73e" />
          <stop offset="0.55" stopColor="#fff7df" />
          <stop offset="0.75" stopColor="#c7922a" />
          <stop offset="1" stopColor="#f6d873" />
        </linearGradient>
        <radialGradient id="pop-mouth" cx="0.5" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#3a1410" />
          <stop offset="1" stopColor="#120605" />
        </radialGradient>
        <linearGradient id="pop-gloss" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="0.4" stopColor="#ffffff" stopOpacity="0.05" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id="pop-rim" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffc777" stopOpacity="0.45" />
          <stop offset="0.3" stopColor="#ffc777" stopOpacity="0" />
        </linearGradient>
        <clipPath id="pop-cone-clip">
          <path d="M27 20 L50 66 L73 20 A23 6 0 0 1 27 20 Z" />
        </clipPath>
      </defs>

      {/* Cone body: ivory paper, then deep rose and champagne bands clipped to the cone. The palette is taken
          from the Congrats greeting footage (blush dress, champagne light, gold bokeh). */}
      <g clipPath="url(#pop-cone-clip)">
        <rect x="24" y="12" width="52" height="60" fill="#f8ecd9" />
        {/* Bands and thin gold pinstripes, slanted 26 degrees. Drawn as polygons rather than rotated groups,
            because the reduced-motion rules reset every CSS transform inside the ritual visual. */}
        {STRIPES.map((s, i) => (
          <polygon key={i} points={s.points} fill={s.fill} opacity={s.fill === PIN ? 0.95 : 1} />
        ))}
        {/* gloss down the cone: a bright left edge falling to a soft shadow on the right */}
        <path d="M27 20 L50 66 L73 20 A23 6 0 0 1 27 20 Z" fill="url(#pop-gloss)" />
        {/* warm rim light from the sparkler on the left of the frame */}
        <path d="M27 20 L50 66 L73 20 A23 6 0 0 1 27 20 Z" fill="url(#pop-rim)" />
      </g>

      {/* The open mouth and its crimped foil ring. */}
      <ellipse cx="50" cy="20" rx="23" ry="6" fill="url(#pop-mouth)" />
      <ellipse cx="50" cy="20" rx="23" ry="6" fill="none" stroke="url(#pop-foil)" strokeWidth="3.4" />
      {/* a crimped foil fringe stands up around the back of the rim */}
      <g fill="url(#pop-foil)" stroke="#b9842a" strokeWidth="0.3">
        <path d="M27 20l1.4-3.4 1.6 3M33.5 16.5l1.3-3.6 1.6 3.2M41 14l1.3-3.6 1.7 3.3M49 13l1.2-3.6 1.7 3.4M58 14l1.3-3.6 1.6 3.3M65.5 16.5l1.4-3.6 1.5 3.2M71 19l1.5-3.2 1.4 2.8" />
      </g>
      {/* a sheen on the near lip of the mouth */}
      <path d="M31 23q19 7 38 0" fill="none" stroke="#fff7df" strokeWidth="1" opacity="0.7" />
      {/* the cone's outline keeps it crisp over any frame */}
      <path d="M27 20 L50 66 L73 20" fill="none" stroke="#9a5a2a" strokeWidth="0.8" opacity="0.5" />
    </svg>
  );
}

/** The single sad streamer that droops over the rim when the popper only fizzles. */
function LimpStreamer() {
  return (
    <svg className="pop-droop" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path d="M52 20 C58 24 60 33 56 41 C53 47 55 55 51 60" fill="none" stroke="#8a7c84" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="51" cy="61" r="2.4" fill="#6f646b" />
    </svg>
  );
}
