/**
 * The illustration on the front of the greeting card that lies on the carton lid (CartonScene).
 * Flat, drawn by the team in SVG (no photos, no generated images). Decorative: hidden from assistive tech.
 * The same art for Wish and Dread, so the card never hints at the mood.
 *   halloween: a crooked witch hat with a purple band and a brass buckle, a spider on a thread, two sparkles.
 *   christmas: a pine sprig with red berries under a gold star.
 */
import type { ReactNode } from "react";

type Theme = "christmas" | "halloween";

/** A four-point sparkle centred on (x, y). */
function Sparkle({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  const k = r * 0.28;
  return <path d={`M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r}Z`} fill={fill} />;
}

function WitchHat() {
  return (
    <>
      {/* The thread and the spider hanging from the tip. */}
      <path d="M86 0 L86 30" stroke="#24132b" strokeWidth="0.9" />
      <g transform="translate(86 34)">
        <g stroke="#24132b" strokeWidth="1.3" fill="none" strokeLinecap="round">
          <path d="M-2 -1 Q-7 -6 -10 -2" />
          <path d="M-2 0 Q-8 -1 -11 3" />
          <path d="M-2 1 Q-7 4 -9 8" />
          <path d="M2 -1 Q7 -6 10 -2" />
          <path d="M2 0 Q8 -1 11 3" />
          <path d="M2 1 Q7 4 9 8" />
        </g>
        <ellipse cx="0" cy="1" rx="3.4" ry="4.2" fill="#24132b" />
        <circle cx="0" cy="-3.6" r="2.3" fill="#24132b" />
      </g>
      {/* Brim, cone with a bent tip, band and buckle. */}
      <ellipse cx="46" cy="84" rx="43" ry="9.5" fill="#24132b" />
      <ellipse cx="46" cy="82.6" rx="37" ry="6.4" fill="#33203d" />
      <path d="M21 81 C29 63 34 45 41 28 C45 18 52 11 63 9 C57 15 55 21 56 29 C59 46 64 64 72 81 Z" fill="#2c1b35" />
      <path d="M39 32 C35 47 31 61 27 74" stroke="#ffffff" strokeOpacity="0.13" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M24 72 C37 76.5 57 76.5 69.5 72 L72 80.5 C57 85 36 85 21.5 80.5 Z" fill="#7b4db3" />
      <rect x="41" y="72.6" width="10" height="9.4" rx="1.4" fill="none" stroke="#e9c46a" strokeWidth="2.2" />
      <Sparkle x={12} y={22} r={5} fill="#fff1dc" />
      <Sparkle x={70} y={50} r={3.2} fill="#fff1dc" />
    </>
  );
}

function PineSprig() {
  // Needles along a gently curved stem, in three greens, then berries and the star.
  const needles: ReactNode[] = [];
  const greens = ["#2f7d57", "#3f9668", "#24644a"];
  for (let i = 0; i <= 15; i++) {
    const t = i / 15;
    const x = 8 + 80 * t;
    const y = 90 - 50 * t - 10 * Math.sin(Math.PI * t);
    const len = 13 - 5 * t;
    for (const side of [-1, 1]) {
      const a = (-0.55 + side * 0.95) + 0.35 * Math.sin(i * 1.7);
      needles.push(
        <path
          key={`${i}${side}`}
          d={`M${x.toFixed(1)} ${y.toFixed(1)} l${(Math.cos(a) * len).toFixed(1)} ${(Math.sin(a) * len - 3).toFixed(1)}`}
          stroke={greens[(i + (side > 0 ? 1 : 0)) % 3]}
          strokeWidth="2.6"
          strokeLinecap="round"
        />,
      );
    }
  }
  return (
    <>
      <path d="M8 90 C30 74 58 52 88 40" stroke="#6b4426" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {needles}
      <g>
        <circle cx="34" cy="76" r="4.4" fill="#c8323a" />
        <circle cx="41.5" cy="79.5" r="3.8" fill="#b02631" />
        <circle cx="38" cy="70" r="3.4" fill="#d8444b" />
        <circle cx="33" cy="74.6" r="1.2" fill="#ffffff" fillOpacity="0.55" />
      </g>
      <g transform="translate(66 22)">
        <path d="M0 -15 L4.4 -4.8 L15.4 -4.6 L6.8 2.2 L9.6 13 L0 6.8 L-9.6 13 L-6.8 2.2 L-15.4 -4.6 L-4.4 -4.8 Z" fill="#e8b652" />
        <path d="M0 -15 L4.4 -4.8 L15.4 -4.6 L6.8 2.2 L0 0 Z" fill="#f4d27e" />
      </g>
      <Sparkle x={20} y={30} r={4.2} fill="#f5ead2" />
      <Sparkle x={92} y={66} r={3} fill="#f5ead2" />
    </>
  );
}

export function CardArt({ theme }: { theme: Theme }) {
  return (
    <svg className="cs-card-art" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      {theme === "halloween" ? <WitchHat /> : <PineSprig />}
    </svg>
  );
}
