/**
 * The cute Halloween letter (Wish, Requirement 35.4): smiling pumpkins, two small friendly ghosts and a
 * bat garland on cream paper. Same 9:16 viewBox as the other card drawings.
 */

function Pumpkin({ x, y, s, grin }: { x: number; y: number; s: number; grin: "wide" | "small" | "tooth" }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0-9c1-3 3-4 5-4" stroke="#4a6b2a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M2-10c3-2 6-1 7 1-3 1-5 1-7-1Z" fill="#6b8f3a" />
      <ellipse cx="-6" cy="0" rx="6.5" ry="8.5" fill="#e8742a" />
      <ellipse cx="6" cy="0" rx="6.5" ry="8.5" fill="#e8742a" />
      <ellipse cx="0" cy="0" rx="7" ry="9" fill="#f08a36" />
      <path d="M0-8.5v17M-6-7.5c-2 5-2 10 0 15M6-7.5c2 5 2 10 0 15" stroke="#c95e1c" strokeWidth="0.6" fill="none" opacity="0.7" />
      {/* happy eyes: little closed arcs */}
      <path d="M-6-2q2-2.4 4 0M2-2q2-2.4 4 0" stroke="#5a2a0a" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      {grin === "wide" && <path d="M-5 2.5q5 5 10 0q-5 2.4-10 0Z" fill="#5a2a0a" />}
      {grin === "small" && <path d="M-2.5 3q2.5 2.4 5 0" stroke="#5a2a0a" strokeWidth="1.2" fill="none" strokeLinecap="round" />}
      {grin === "tooth" && (
        <>
          <path d="M-4.5 2.5q4.5 4.6 9 0q-4.5 2-9 0Z" fill="#5a2a0a" />
          <rect x="-0.9" y="3" width="1.8" height="1.4" rx="0.3" fill="#f08a36" />
        </>
      )}
      <circle cx="-7.5" cy="1.8" r="1.3" fill="#f4a3a0" opacity="0.7" />
      <circle cx="7.5" cy="1.8" r="1.3" fill="#f4a3a0" opacity="0.7" />
    </g>
  );
}

function Ghost({ x, y, s, className }: { x: number; y: number; s: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className={className}>
        <path d="M-8 4c0-9 3-14 8-14s8 5 8 14v8l-2.7-2-2.6 2.4L0 10l-2.7 2.4L-5.3 10-8 12Z" fill="#fffdf7" stroke="#d9d2e6" strokeWidth="0.5" />
        <ellipse cx="-3" cy="-1" rx="1.3" ry="1.7" fill="#3a2a4a" />
        <ellipse cx="3" cy="-1" rx="1.3" ry="1.7" fill="#3a2a4a" />
        <path d="M-1.4 2.6q1.4 1.3 2.8 0" stroke="#3a2a4a" strokeWidth="0.8" fill="none" strokeLinecap="round" />
        <circle cx="-5" cy="1.6" r="1" fill="#f4b8c6" opacity="0.8" />
        <circle cx="5" cy="1.6" r="1" fill="#f4b8c6" opacity="0.8" />
      </g>
    </g>
  );
}

function Bat({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 0c-1.4-1.6-3.6-2-5.6-1.4 1 .6 1.4 1.6 1.2 2.6-1.4-.6-3-.4-4.2.4 1.6.2 2.8 1 3.4 2.2C-3.6 2.6-1.4 2.8 0 4c1.4-1.2 3.6-1.4 5.2-.2.6-1.2 1.8-2 3.4-2.2-1.2-.8-2.8-1-4.2-.4-.2-1 .2-2 1.2-2.6C3.6-2 1.4-1.6 0 0Z"
      fill="#4a2d6b"
    />
  );
}

export function HalloweenLetter() {
  return (
    <svg className="ac-art" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="hl-paper" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#f6ead2" />
        </linearGradient>
      </defs>
      <rect x="9" y="16" width="72" height="128" rx="2.4" fill="url(#hl-paper)" />
      <rect x="13" y="20" width="64" height="120" rx="1.6" fill="none" stroke="#e8742a" strokeWidth="0.7" strokeDasharray="2.4 1.6" />
      {/* a garland of bats on a string */}
      <path d="M13 28q16 7 32 0q16 7 32 0" stroke="#8a6aa8" strokeWidth="0.4" fill="none" />
      <Bat x={21} y={30} s={0.9} />
      <Bat x={45} y={27.5} s={1.05} />
      <Bat x={69} y={30} s={0.9} />
      {/* candy corn scattered by the pumpkins */}
      {[
        [20, 131, -20],
        [70, 133, 25],
        [56, 140, -8],
      ].map(([x, y, r]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${r})`}>
          <path d="M-2.2 2.4L0-3.6 2.2 2.4Q0 3.4-2.2 2.4Z" fill="#fff6dc" />
          <path d="M-1.5 0.4L0-3.6 1.5 0.4Z" fill="#f2a43a" />
          <path d="M-0.8-1.6L0-3.6 0.8-1.6Z" fill="#e8742a" />
        </g>
      ))}
      <Pumpkin x={28} y={128} s={0.95} grin="wide" />
      <Pumpkin x={48} y={131} s={1.2} grin="tooth" />
      <Pumpkin x={66} y={129} s={0.85} grin="small" />
      <Ghost x={18} y={52} s={0.85} className="ac-bob" />
      <Ghost x={72} y={96} s={0.75} className="ac-bob ac-bob-2" />
    </svg>
  );
}

/**
 * Placeholder: the same letter after the fire, for the Halloween Dread card. Charred paper with a dead
 * pumpkin. Same 90 x 160 viewBox as ChristmasDarkLetter. The art task replaces this drawing.
 */
export function HalloweenDarkLetter() {
  return (
    <svg className="ac-art" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="hd-paper" cx="0.5" cy="0.4" r="0.75">
          <stop offset="0" stopColor="#24140f" />
          <stop offset="0.7" stopColor="#120807" />
          <stop offset="1" stopColor="#060302" />
        </radialGradient>
      </defs>
      <rect x="9" y="16" width="72" height="128" rx="2.4" fill="url(#hd-paper)" />
      <rect x="13" y="20" width="64" height="120" rx="1.6" fill="none" stroke="#5a1414" strokeWidth="0.5" strokeDasharray="5 2 1 2" opacity="0.8" />
      <ellipse cx="45" cy="130" rx="9" ry="7" fill="#2a1408" />
      <path d="M41 128l2-2 2 2M47 128l2-2 2 2M40 133q5 3 10 0" stroke="#7a0d12" strokeWidth="0.9" fill="none" strokeLinecap="round" />
      <circle cx="28" cy="112" r="1.2" fill="#7a0d12" />
      <circle cx="62" cy="108" r="0.9" fill="#7a0d12" />
    </svg>
  );
}

/**
 * Placeholder: the figure that lunges from the burned Halloween letter, a pumpkin-headed ghost.
 * Stylized, no wounds. Same 100 x 130 viewBox as ChristmasScare. The art task replaces this drawing.
 */
export function HalloweenScare() {
  return (
    <svg className="ac-scare-art" viewBox="0 0 100 130" aria-hidden="true">
      {/* the sheet */}
      <path d="M18 70c0-20 14-30 32-30s32 10 32 30v52l-8-6-8 7-8-7-8 7-8-7-8 7-8-7-8 6Z" fill="#d8d2c2" opacity="0.92" />
      {/* the pumpkin head */}
      <ellipse cx="50" cy="40" rx="26" ry="22" fill="#a8461a" />
      <path d="M50 18c0-6 3-9 7-10" stroke="#3a4a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M34 34l8 6-9 3ZM66 34l-8 6 9 3Z" fill="#120404" />
      <path d="M34 50c6 8 26 8 32 0l-4 6-4-4-4 5-4-5-4 5-4-5-4 4Z" fill="#120404" />
      <circle cx="38" cy="39" r="1.4" fill="#ff2a1a" />
      <circle cx="62" cy="39" r="1.4" fill="#ff2a1a" />
    </svg>
  );
}
