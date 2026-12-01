"use client";

import { useEffect, useState, type CSSProperties } from "react";

/**
 * The Wish payoff for the Congrats popper (Requirement 41): a burst of confetti and curling streamers
 * that fly up out of the cone, arc over and drift down, then clear so the scene settles. Decorative only,
 * hidden from assistive technology.
 *
 * Every piece is laid out once at module load from a seeded sequence, so the burst looks the same on every
 * render and never depends on the mood. Each piece carries its own flight as CSS custom properties; the
 * animation runs once (no loop), so nothing strobes.
 *
 * Reduced motion: the global reduced-motion rules switch off the transform flights, so the pieces are
 * placed at a scattered resting spot (`--sx`, `--sy`) and only the whole burst fades in.
 */

/**
 * Foil colors matched to the Congrats greeting footage (public/templates/congrats-greeting.mp4): gold and
 * champagne sparkler light, ivory, the blush of the dress, a deeper rose and a little silver.
 * Each pair is [base, sheen]; pieces get a diagonal metallic highlight.
 */
const COLORS: ReadonlyArray<readonly [string, string]> = [
  ["#d9a441", "#ffe7a8"],
  ["#e8cf9f", "#fff6e0"],
  ["#fbf1e1", "#ffffff"],
  ["#e3a6a0", "#fbd9d3"],
  ["#b4505c", "#e48d95"],
  ["#c9ccd3", "#f4f6f9"],
];

interface Piece {
  streamer: boolean;
  /** Round foil sequins, like the gold dots in the footage. */
  sequin: boolean;
  color: readonly [string, string];
  /** Launch offset from the cone mouth, in px. */
  x: number;
  /** Sideways drift at the end of the flight, in px. */
  tx: number;
  /** Peak height of the arc (negative, up), in px. */
  rise: number;
  /** Where the piece lands relative to the mouth (positive, down), in px. */
  fall: number;
  /** Final rotation, in degrees. */
  rot: number;
  delay: number;
  dur: number;
  size: number;
  /** Resting scatter spot for reduced motion, as scene percentages. */
  sx: number;
  sy: number;
}

/** A tiny deterministic generator, so the burst is identical every time without a hydration mismatch. */
function makePieces(): Piece[] {
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  const count = 92;
  const pieces: Piece[] = [];
  for (let i = 0; i < count; i++) {
    const streamer = i % 5 === 0;
    const sequin = !streamer && i % 3 === 0;
    const side = rnd() * 2 - 1; // -1 left, +1 right
    const spread = 60 + rnd() * 120;
    pieces.push({
      streamer,
      sequin,
      color: COLORS[Math.floor(rnd() * COLORS.length)],
      x: side * (6 + rnd() * 26),
      tx: side * spread,
      rise: -(140 + rnd() * 150),
      fall: 150 + rnd() * 260,
      rot: (rnd() * 2 - 1) * (streamer ? 540 : 900),
      delay: rnd() * 0.16,
      dur: 1.5 + rnd() * 0.8,
      size: streamer ? 5 + rnd() * 3 : 7 + rnd() * 6,
      sx: 50 + side * (10 + rnd() * 40),
      sy: 8 + rnd() * 78,
    });
  }
  return pieces;
}

const PIECES = makePieces();

export function Confetti({ reduced }: { reduced: boolean }) {
  // Reduced motion gets a one-step opacity fade through a transition (keyframes are switched off).
  const [shown, setShown] = useState(!reduced);
  useEffect(() => {
    if (!reduced) return;
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, [reduced]);

  return (
    <div className={`pop-confetti${reduced ? " pop-confetti-reduced" : ""}`} data-shown={shown || undefined} aria-hidden="true">
      {PIECES.map((p, i) => (
        <i
          key={i}
          className={p.streamer ? "pop-piece pop-piece-streamer" : p.sequin ? "pop-piece pop-piece-sequin" : "pop-piece"}
          style={
            {
              background: `linear-gradient(135deg, ${p.color[0]} 0%, ${p.color[1]} 45%, ${p.color[0]} 70%)`,
              width: `${p.size}px`,
              height: `${p.streamer ? p.size * 4 : p.sequin ? p.size : p.size * 1.4}px`,
              "--x": `${p.x}px`,
              "--tx": `${p.tx}px`,
              "--rise": `${p.rise}px`,
              "--fall": `${p.fall}px`,
              "--rot": `${p.rot}deg`,
              "--delay": `${p.delay}s`,
              "--dur": `${p.dur}s`,
              "--sx": `${p.sx}%`,
              "--sy": `${p.sy}%`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
