/**
 * Flat stationery drawings for the Animated_Cards (Requirement 36.1). Each drawing fills the 9:16 stage
 * (viewBox 0 0 90 160), so it lines up with the frame the opening text is placed in.
 * Decorative only: hidden from assistive technology.
 */

/** A holly sprig: three leaves and berries, drawn at the origin. */
function Holly({ x, y, flip = false, dead = false }: { x: number; y: number; flip?: boolean; dead?: boolean }) {
  const leaf = dead ? "#2a2219" : "#2f6b3a";
  const vein = dead ? "#120d08" : "#1f4a28";
  const berry = dead ? "#3a0a0a" : "#c4232b";
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <path d="M0 0c3-4 8-5 12-3-1 2 1 3 0 5 2 0 3 2 2 4-4 1-9 0-14-6Z" fill={leaf} />
      <path d="M0 0c-1-5 1-10 5-13 1 2 3 2 4 4 1-1 3 0 3 2-2 4-6 6-12 7Z" fill={leaf} />
      <path d="M0 0c4 2 6 6 6 11-2 0-3 2-5 1 0 2-2 3-4 2-1-4 0-9 3-14Z" fill={leaf} opacity="0.92" />
      <path d="M0 0l11-2M0 0l9-9M0 0l3 11" stroke={vein} strokeWidth="0.5" fill="none" />
      <circle cx="-1" cy="-2" r="1.9" fill={berry} />
      <circle cx="1.8" cy="-0.2" r="1.7" fill={berry} />
      <circle cx="-1.6" cy="1.4" r="1.5" fill={berry} />
      {!dead && <circle cx="-1.6" cy="-2.6" r="0.5" fill="#fff" opacity="0.7" />}
    </g>
  );
}

/** A fir branch with needles, from (x, y) toward the right. */
function Fir({ x, y, len, angle, dead = false }: { x: number; y: number; len: number; angle: number; dead?: boolean }) {
  const n = Math.floor(len / 2.2);
  const color = dead ? "#1e1a14" : "#2d5a34";
  const dark = dead ? "#0f0c08" : "#1e4026";
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path d={`M0 0L${len} 0`} stroke={dead ? "#2a1d12" : "#5a3b20"} strokeWidth="0.9" />
      {Array.from({ length: n }, (_, i) => {
        const px = 1 + i * 2.2;
        const l = 4.6 * (1 - (i / n) * 0.55);
        return (
          <g key={i}>
            <path d={`M${px} 0l${l * 0.6} ${-l}`} stroke={i % 2 ? color : dark} strokeWidth="0.8" strokeLinecap="round" />
            <path d={`M${px} 0l${l * 0.6} ${l}`} stroke={i % 2 ? dark : color} strokeWidth="0.8" strokeLinecap="round" />
          </g>
        );
      })}
    </g>
  );
}

/** A glass bauble on a thread. */
function Bauble({ x, y, r, color, broken = false }: { x: number; y: number; r: number; color: string; broken?: boolean }) {
  return (
    <g>
      <path d={`M${x} ${y - r - 6}V${y - r - 1}`} stroke="#b8893a" strokeWidth="0.4" />
      <rect x={x - 1.2} y={y - r - 1.6} width="2.4" height="1.8" rx="0.4" fill="#c9a24e" />
      {broken ? (
        <path d={`M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0l-1.5 1.2-1.3-1.8-1.6 2.2-1.4-1.6-1.5 1.4Z`} fill={color} />
      ) : (
        <>
          <circle cx={x} cy={y} r={r} fill={color} />
          <path d={`M${x - r * 0.95} ${y + r * 0.1}q${r} ${r * 0.5} ${r * 1.9} 0`} stroke="#f6e2a8" strokeWidth="0.5" fill="none" opacity="0.8" />
          <ellipse cx={x - r * 0.38} cy={y - r * 0.4} rx={r * 0.28} ry={r * 0.18} fill="#fff" opacity="0.55" />
        </>
      )}
    </g>
  );
}

/** The Christmas letter by day: cream paper, a gold frame, holly at the top, fir and baubles below. */
export function ChristmasLetter() {
  return (
    <svg className="ac-art" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="xl-paper" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.6" stopColor="#fbf2de" />
          <stop offset="1" stopColor="#f3e6c8" />
        </linearGradient>
        <radialGradient id="xl-warm" cx="0.5" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#fff6dc" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff6dc" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="9" y="16" width="72" height="128" rx="1.6" fill="url(#xl-paper)" />
      <rect x="9" y="16" width="72" height="128" rx="1.6" fill="url(#xl-warm)" />
      <rect x="13" y="20" width="64" height="120" rx="1" fill="none" stroke="#b8893a" strokeWidth="0.7" />
      <rect x="14.6" y="21.6" width="60.8" height="116.8" rx="0.8" fill="none" stroke="#b8893a" strokeWidth="0.25" />
      {/* a small star above the words */}
      <path d="M45 25.5l1.1 2.4 2.6.3-1.9 1.8.5 2.6-2.3-1.3-2.3 1.3.5-2.6-1.9-1.8 2.6-.3Z" fill="#c99a45" />
      <Holly x={17} y={24} />
      <Holly x={73} y={24} flip />
      {/* fir garland along the bottom with baubles hanging from it */}
      <Fir x={8} y={132} len={40} angle={-8} />
      <Fir x={82} y={132} len={40} angle={188} />
      <Fir x={30} y={136} len={30} angle={-2} />
      <Bauble x={24} y={128} r={3.2} color="#b8232f" />
      <Bauble x={45} y={131} r={3.8} color="#c99a45" />
      <Bauble x={66} y={128} r={3.2} color="#2f6b3a" />
      <path d="M38 141c2-2 5-2 7 0 2-2 5-2 7 0" stroke="#b8232f" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** The same letter after the fire: charred paper, torn edges, dead holly, a broken bauble, blood. */
export function ChristmasDarkLetter() {
  return (
    <svg className="ac-art" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="xd-paper" cx="0.5" cy="0.4" r="0.75">
          <stop offset="0" stopColor="#2a1512" />
          <stop offset="0.7" stopColor="#140908" />
          <stop offset="1" stopColor="#070303" />
        </radialGradient>
        <radialGradient id="xd-candle" cx="0.5" cy="0.32" r="0.5">
          <stop offset="0" stopColor="#ff7a2a" stopOpacity="0.22" />
          <stop offset="1" stopColor="#ff7a2a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d="M9 18l6-2 4 2 7-1 5 2 8-2 5 1 7-1 6 2 6-1 5 1 4-1 1 6-1 8 1 9-2 8 1 10-1 9 2 8-1 11 1 9-2 8 1 7-1 9 1 7-5 1-6-2-7 1-5-1-8 2-6-1-7 1-5-1-7 1-4-1-1-7 1-9-1-8 2-9-1-10 1-8-2-9 1-10-1-8 2-9-1-9 1-8Z"
        fill="url(#xd-paper)"
      />
      <rect x="9" y="16" width="72" height="128" fill="url(#xd-candle)" />
      <path d="M13 22h64v114H13Z" fill="none" stroke="#5a1414" strokeWidth="0.5" strokeDasharray="5 2 1 2" opacity="0.8" />
      <Holly x={17} y={25} dead />
      <Holly x={73} y={25} flip dead />
      <Fir x={8} y={132} len={40} angle={-12} dead />
      <Fir x={82} y={132} len={40} angle={192} dead />
      <Bauble x={45} y={131} r={3.8} color="#3a0a0a" broken />
      {/* a smear of blood across the corner and a few drops */}
      <path d="M60 104c6 2 12 7 16 14-5-3-9-4-13-4 3 3 4 7 3 11-3-6-7-10-12-12Z" fill="#6e0a10" opacity="0.85" />
      <circle cx="28" cy="112" r="1.3" fill="#7a0d12" />
      <circle cx="31" cy="116" r="0.8" fill="#7a0d12" />
      <circle cx="24" cy="118" r="1" fill="#7a0d12" />
    </svg>
  );
}

/** The figure that lunges from the burned Christmas letter: a hollow-eyed Santa. Stylized, no wounds. */
export function ChristmasScare() {
  return (
    <svg className="ac-scare-art" viewBox="0 0 100 130" aria-hidden="true">
      <defs>
        <radialGradient id="xs-face" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#d8d2c2" />
          <stop offset="0.7" stopColor="#9a9484" />
          <stop offset="1" stopColor="#4e4a40" />
        </radialGradient>
        <radialGradient id="xs-eye" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#000" />
          <stop offset="0.8" stopColor="#0a0000" />
          <stop offset="1" stopColor="#2a0606" />
        </radialGradient>
      </defs>
      {/* hat, ragged at the brim */}
      <path d="M18 42C22 18 46 4 70 10c10 3 16 12 16 20-6-4-12-5-16-3l-4 16Z" fill="#6e0f14" />
      <path d="M14 44c10-6 22-8 36-8s26 3 36 8l-3 6-5-3-4 5-5-4-5 4-4-4-6 4-4-4-5 4-5-4-5 4-4-4-5 4-4-4Z" fill="#cfc8b6" />
      <circle cx="86" cy="32" r="6" fill="#cfc8b6" />
      {/* the face, long and pale */}
      <path d="M20 50c0 26 10 52 30 58 20-6 30-32 30-58Z" fill="url(#xs-face)" />
      <ellipse cx="36" cy="64" rx="8.5" ry="10.5" fill="url(#xs-eye)" />
      <ellipse cx="64" cy="64" rx="8.5" ry="10.5" fill="url(#xs-eye)" />
      <circle cx="37" cy="66" r="1.6" fill="#ff2a1a" />
      <circle cx="63" cy="66" r="1.6" fill="#ff2a1a" />
      <path d="M26 54l16 5M74 54l-16 5" stroke="#2a2620" strokeWidth="2.2" strokeLinecap="round" />
      {/* the mouth, stretched open, teeth, blood at the corners */}
      <path d="M34 84c5 10 27 10 32 0-4 14-28 14-32 0Z" fill="#120404" />
      <path d="M35 85l3 4 3-3 3 4 3-3 3 4 3-3 3 4 3-3 3 4 3-4" stroke="#d8d2c2" strokeWidth="1.3" fill="none" strokeLinejoin="round" />
      <path d="M35 87c-1 5 0 10-1 15M65 87c1 4 0 7 1 11" stroke="#8a0d12" strokeWidth="2" strokeLinecap="round" />
      {/* a ragged beard */}
      <path d="M24 82c4 16 14 30 26 34 12-4 22-18 26-34-4 6-8 9-12 10l-3 10-4-8-4 12-3-12-4 9-3-10c-6-1-10-6-14-11Z" fill="#b9b2a0" opacity="0.92" />
    </svg>
  );
}
