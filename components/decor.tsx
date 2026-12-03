import { useId } from "react";

/** Wax colors for the photo envelope: Christmas oxblood, Halloween black plum, Congrats old gold. */
export type WaxTone = "oxblood" | "plum" | "gold";
const WAX: Record<WaxTone, { hi: string; mid: string; lo: string; deep: string; spec: string; mark: string }> = {
  oxblood: { hi: "#a3242a", mid: "#6e0d14", lo: "#3d050a", deep: "#1e0204", spec: "#ffd2bf", mark: "#8a161d" },
  plum: { hi: "#4d2546", mid: "#2a1027", lo: "#150713", deep: "#070206", spec: "#e9cdea", mark: "#3a1835" },
  gold: { hi: "#e7bd62", mid: "#b5852e", lo: "#74501a", deep: "#3a2608", spec: "#fff4d2", mark: "#c99a3f" },
};

/**
 * Real-looking wax (photo envelope): an irregular poured rim, a pressed disc with the raised W&D mark, lit by
 * one warm light from the upper left (SVG lighting), so it reads as depth, not a flat sticker. Ids come from
 * useId, so many seals on one page never share gradients or filters.
 */
function RealWax({ className, broken, tone }: { className?: string; broken: boolean; tone: WaxTone }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (n: string) => `wax-${tone}-${n}-${uid}`;
  const c = WAX[tone];
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false" data-tone={tone}>
      <defs>
        <radialGradient id={id("body")} cx="38%" cy="32%" r="72%">
          <stop offset="0%" stopColor={c.hi} />
          <stop offset="48%" stopColor={c.mid} />
          <stop offset="82%" stopColor={c.lo} />
          <stop offset="100%" stopColor={c.deep} />
        </radialGradient>
        {/* The pressed disc is concave: dark where the light cannot reach (upper left), lighter opposite. */}
        <linearGradient id={id("disc")} x1="0.2" y1="0.15" x2="0.8" y2="0.9">
          <stop offset="0%" stopColor={c.deep} stopOpacity="0.75" />
          <stop offset="55%" stopColor={c.lo} stopOpacity="0.25" />
          <stop offset="100%" stopColor={c.hi} stopOpacity="0.35" />
        </linearGradient>
        <filter id={id("rough")} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.055" numOctaves="2" seed={tone === "gold" ? 5 : tone === "plum" ? 9 : 3} />
          <feDisplacementMap in="SourceGraphic" scale="6" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id={id("lit")} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="dome" />
          <feSpecularLighting in="dome" surfaceScale="5" specularConstant="0.75" specularExponent="22" lightingColor={c.spec} result="spec">
            <fePointLight x="22" y="12" z="70" />
          </feSpecularLighting>
          <feComposite in="spec" in2="SourceAlpha" operator="in" result="specIn" />
          <feComposite in="SourceGraphic" in2="specIn" operator="arithmetic" k1="0" k2="1" k3="0.7" k4="0" />
        </filter>
      </defs>
      <g filter={`url(#${id("lit")})`}>
        <path
          d="M50 6c6 0 9 4 14 5s10-1 13 4 1 9 4 13 8 6 8 12-4 9-5 14 1 10-4 13-9 1-13 4-6 8-12 8-9-4-14-5-10 1-13-4-1-9-4-13-8-6-8-12 4-9 5-14-1-10 4-13 9-1 13-4 6-8 12-8z"
          fill={`url(#${id("body")})`}
          filter={`url(#${id("rough")})`}
        />
      </g>
      {/* The stamp's pressed disc and its raised lip. */}
      <circle cx="50" cy="50" r="29" fill={`url(#${id("disc")})`} />
      <circle cx="50" cy="50" r="29.5" fill="none" stroke={c.deep} strokeOpacity="0.55" strokeWidth="1.6" transform="translate(-0.7 -0.7)" />
      <circle cx="50" cy="50" r="29.5" fill="none" stroke={c.spec} strokeOpacity="0.32" strokeWidth="1.2" transform="translate(0.8 0.9)" />
      <circle cx="50" cy="50" r="24.5" fill="none" stroke={c.mark} strokeWidth="1.1" strokeOpacity="0.9" />
      <circle cx="50" cy="50" r="24.5" fill="none" stroke={c.spec} strokeOpacity="0.22" strokeWidth="0.7" transform="translate(-0.5 -0.5)" />
      {/* The raised mark: lit edge up-left, shadow down-right, the face in the wax color. */}
      <g fontFamily="IM Fell English, Georgia, serif" fontSize="21" textAnchor="middle">
        <text x="50.9" y="58.1" fill={c.deep} opacity="0.85">
          W&amp;D
        </text>
        <text x="49.3" y="56.5" fill={c.spec} opacity="0.5">
          W&amp;D
        </text>
        <text x="50" y="57.3" fill={c.mark}>
          W&amp;D
        </text>
      </g>
      {broken && (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M31 16 L47 42 L40 55 L57 82" stroke={c.deep} strokeWidth="3.4" />
          <path d="M32.4 15.4 L48.4 41.6 L41.4 54.6 L58.4 81.6" stroke={c.spec} strokeOpacity="0.35" strokeWidth="0.9" />
        </g>
      )}
    </svg>
  );
}

/**
 * Decorative wax seal, broken seal and drips. Hidden from assistive tech. Without a `tone` it draws the
 * original flat red seal (share panel, final card); with a tone it draws real-looking wax.
 */
export function WaxSeal({ className, broken = false, tone }: { className?: string; broken?: boolean; tone?: WaxTone }) {
  if (tone) return <RealWax className={className} broken={broken} tone={tone} />;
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
