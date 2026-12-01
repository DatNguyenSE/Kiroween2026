import { preload } from "react-dom";

/**
 * The Christmas Animated_Card art (Requirement 36.1), on real photographs (rituals-contract.md "Image
 * policy"; sources in docs/attributions/christmas.md, made by scripts/prepare-photos-christmas.ts).
 * Each letter fills the 9:16 stage (viewBox 0 0 90 160), so the paper lines up with the frame the opening
 * text is placed in: the paper spans x 9 % to 92 % and y 17 % to 77 %, and the text sits at y 36 %.
 * The photos stay still; the small lights and the eyes move in code. Decorative only.
 *
 * Motion lives in the <style> below, scoped by the `xp-` prefix. Slow opacity changes only, no flashes;
 * the Animated_Card's reduced-motion rule (`.ac-reduced *`) and the media query below stop them.
 */

const PHOTO = "/photo/christmas";

const STYLE = `
.xp-glow { animation: xp-breathe 4.2s ease-in-out infinite alternate; }
.xp-glow-2 { animation-duration: 5.6s; animation-delay: -2.1s; }
.xp-glow-3 { animation-duration: 3.7s; animation-delay: -1.2s; }
@keyframes xp-breathe { from { opacity: 0.45; } to { opacity: 1; } }
.xp-eyes { animation: xp-ignite 0.5s ease-out 0.18s both; }
@keyframes xp-ignite { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .xp-glow, .xp-eyes { animation: none; }
}
`;

/** Fetch the Dread pictures while the letter is read, so the scare never waits on the network. */
function usePreload() {
  preload(`${PHOTO}/scare.webp`, { as: "image" });
  preload(`${PHOTO}/letter-dread.webp`, { as: "image" });
}

/** A soft warm light, like a fairy light out of focus at the edge of the table. */
function Glow({ x, y, r, cls = "" }: { x: number; y: number; r: number; cls?: string }) {
  return <circle className={`xp-glow ${cls}`} cx={x} cy={y} r={r} fill="url(#xp-bokeh)" style={{ mixBlendMode: "screen" }} />;
}

/** The Christmas letter: a blank card on a wooden table among pine cones, stars and a doily, in warm light. */
export function ChristmasLetter() {
  usePreload();
  return (
    <svg className="ac-art" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <style>{STYLE}</style>
      <defs>
        <radialGradient id="xp-bokeh">
          <stop offset="0" stopColor="#fff1c8" stopOpacity="0.9" />
          <stop offset="0.35" stopColor="#ffc46a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ff9a3a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="xp-candle" cx="0.5" cy="0.36" r="0.55">
          <stop offset="0" stopColor="#ffe2a8" stopOpacity="0.16" />
          <stop offset="1" stopColor="#ffe2a8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <image href={`${PHOTO}/letter-wish.webp`} x="0" y="0" width="90" height="160" preserveAspectRatio="xMidYMid slice" />
      <rect width="90" height="160" fill="url(#xp-candle)" style={{ mixBlendMode: "screen" }} />
      {/* Warm lights around the table, never over the paper. */}
      <Glow x={4} y={12} r={7} />
      <Glow x={86} y={30} r={6} cls="xp-glow-2" />
      <Glow x={3} y={92} r={5.5} cls="xp-glow-3" />
      <Glow x={87} y={128} r={8} />
      <Glow x={14} y={150} r={6} cls="xp-glow-2" />
      <Glow x={70} y={152} r={5} cls="xp-glow-3" />
    </svg>
  );
}

/** The same letter after the fire: the table gone dark, the page charred along a ragged edge. */
export function ChristmasDarkLetter() {
  return (
    <svg className="ac-art" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <style>{STYLE}</style>
      <defs>
        <radialGradient id="xp-heat" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ff6a24" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ff6a24" stopOpacity="0" />
        </radialGradient>
      </defs>
      <image href={`${PHOTO}/letter-dread.webp`} x="0" y="0" width="90" height="160" preserveAspectRatio="xMidYMid slice" />
      {/* The last heat in a few spots of the burned edge, dying slowly. */}
      <g style={{ mixBlendMode: "screen" }}>
        <ellipse className="xp-glow" cx="12" cy="44" rx="4" ry="7" fill="url(#xp-heat)" />
        <ellipse className="xp-glow xp-glow-2" cx="80" cy="34" rx="5" ry="4" fill="url(#xp-heat)" />
        <ellipse className="xp-glow xp-glow-3" cx="77" cy="92" rx="3.5" ry="6" fill="url(#xp-heat)" />
        <ellipse className="xp-glow xp-glow-2" cx="30" cy="121" rx="6" ry="3" fill="url(#xp-heat)" />
      </g>
    </svg>
  );
}

/**
 * The figure that lunges from the burned letter: an old Santa statue in the dark, lit red from below,
 * its eyes lit from inside. A statue, not a person; no wounds.
 */
export function ChristmasScare() {
  return (
    <svg className="ac-scare-art" viewBox="0 0 100 130" aria-hidden="true">
      <style>{STYLE}</style>
      <defs>
        <radialGradient id="xp-fade" cx="0.48" cy="0.5" r="0.56">
          <stop offset="0.72" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <mask id="xp-edge" maskContentUnits="userSpaceOnUse">
          <rect width="100" height="130" fill="url(#xp-fade)" />
        </mask>
        <radialGradient id="xp-iris">
          <stop offset="0" stopColor="#fff4d6" />
          <stop offset="0.25" stopColor="#ffb04a" />
          <stop offset="0.6" stopColor="#ff2a12" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ff2a12" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="xp-halo">
          <stop offset="0" stopColor="#ff3a1a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ff3a1a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <image href={`${PHOTO}/scare.webp`} x="0" y="0" width="100" height="130" mask="url(#xp-edge)" />
      <g className="xp-eyes" style={{ mixBlendMode: "screen" }}>
        <circle cx="33.3" cy="59.6" r="11" fill="url(#xp-halo)" />
        <circle cx="58" cy="55.1" r="11" fill="url(#xp-halo)" />
        <circle cx="33.3" cy="59.6" r="3.6" fill="url(#xp-iris)" />
        <circle cx="58" cy="55.1" r="3.6" fill="url(#xp-iris)" />
      </g>
    </svg>
  );
}
