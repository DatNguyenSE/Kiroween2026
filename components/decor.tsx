/** Decorative wax seal, broken seal and drips. Hidden from assistive tech. */
export function WaxSeal({ className, broken = false }: { className?: string; broken?: boolean }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={broken ? "waxb" : "wax"} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#c62a2a" />
          <stop offset="60%" stopColor="#8a1010" />
          <stop offset="100%" stopColor="#4a0505" />
        </radialGradient>
      </defs>
      <path
        d="M50 4c6 0 9 5 14 6s11-1 14 4 1 10 4 14 9 6 9 12-5 9-6 14 1 11-4 14-10 1-14 4-6 9-12 9-9-5-14-6-11 1-14-4-1-10-4-14-9-6-9-12 5-9 6-14-1-11 4-14 10-1 14-4 6-9 12-9z"
        fill={`url(#${broken ? "waxb" : "wax"})`}
      />
      <circle cx="50" cy="50" r="27" fill="none" stroke="#5a0808" strokeWidth="3" opacity="0.8" />
      <text x="50" y="58" textAnchor="middle" fontFamily="IM Fell English, Georgia, serif" fontSize="24" fill="#f3c7a8" opacity="0.9">
        W&amp;D
      </text>
      {broken && <path d="M30 18 L48 44 L40 56 L58 80" stroke="#2a0303" strokeWidth="4" fill="none" strokeLinecap="round" />}
    </svg>
  );
}

const DRIPS = [
  { left: "7%", h: 46, d: 2.6, delay: 0 },
  { left: "19%", h: 82, d: 3.4, delay: 0.3 },
  { left: "33%", h: 30, d: 2.2, delay: 0.6 },
  { left: "52%", h: 64, d: 3.0, delay: 0.1 },
  { left: "67%", h: 96, d: 3.8, delay: 0.5 },
  { left: "81%", h: 38, d: 2.4, delay: 0.2 },
  { left: "92%", h: 58, d: 3.1, delay: 0.7 },
];

/** Slow blood drips. Animate only inside a `.mood-dread` ancestor; `still` draws them at rest. */
export function Drips({ still = false, count = DRIPS.length }: { still?: boolean; count?: number }) {
  return (
    <div className={`drips${still ? " static" : ""}`} aria-hidden="true">
      {DRIPS.slice(0, count).map((d, i) => (
        <span
          key={i}
          className="drip"
          style={{ left: d.left, ["--h" as string]: `${still ? d.h * 0.45 : d.h}px`, ["--d" as string]: `${d.d}s`, ["--delay" as string]: `${d.delay}s` }}
        />
      ))}
    </div>
  );
}
