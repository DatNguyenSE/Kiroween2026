import { preload } from "react-dom";

/**
 * The Halloween Animated_Card art (Requirements 35.4, 36.1), on real photographs (rituals-contract.md
 * "Image policy"; sources in docs/attributions/halloween.md, made by scripts/prepare-photos-halloween.ts).
 * Each letter fills the 9:16 stage (viewBox 0 0 90 160). The paper, a blank notepad among autumn leaves,
 * candles and an old book, spans x 10 % to 97 % and y 29 % to 90 %; the opening text sits at y 42 %
 * (CARD_AUTO_OVERLAY.halloween), where a soft wash keeps the page calm. The photos stay still; the candle
 * light, the blood and the pumpkin's eyes move in code. Decorative only.
 *
 * Motion lives in the <style> below, scoped by the `hp-` prefix: slow opacity and stroke changes, no
 * flashes. The Animated_Card's reduced-motion rule (`.ac-reduced *`) and the media query below stop them.
 */

const PHOTO = "/photo/halloween";

const STYLE = `
.hp-glow { animation: hp-breathe 3.8s ease-in-out infinite alternate; }
.hp-glow-2 { animation-duration: 5.2s; animation-delay: -1.9s; }
.hp-glow-3 { animation-duration: 4.4s; animation-delay: -3.1s; }
@keyframes hp-breathe { from { opacity: 0.5; } to { opacity: 1; } }
.hp-drip { stroke-dasharray: 1; stroke-dashoffset: 1; animation: hp-run 1.4s cubic-bezier(0.4, 0, 0.6, 1) 0.15s both; }
.hp-drip-2 { animation-duration: 1.8s; animation-delay: 0.3s; }
.hp-drip-3 { animation-duration: 1.2s; animation-delay: 0.45s; }
@keyframes hp-run { to { stroke-dashoffset: 0; } }
.hp-bead { opacity: 0; animation: hp-ignite 0.5s ease-out 1.3s both; }
.hp-eyes { animation: hp-ignite 0.45s ease-out 0.15s both; }
.hp-ember { animation: hp-breathe 1.6s ease-in-out 0.6s infinite alternate; }
@keyframes hp-ignite { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .hp-glow, .hp-eyes, .hp-ember, .hp-bead { animation: none; opacity: 1; }
  .hp-drip { animation: none; stroke-dashoffset: 0; }
}
`;

/** Fetch the Dread pictures while the letter is read, so the scare never waits on the network. */
function usePreload() {
  preload(`${PHOTO}/scare.webp`, { as: "image" });
  preload(`${PHOTO}/letter-dread.webp`, { as: "image" });
  preload(`${PHOTO}/web.webp`, { as: "image" });
}

/** A soft warm light, like a candle flame out of focus. */
function Glow({ x, y, r, cls = "" }: { x: number; y: number; r: number; cls?: string }) {
  return <circle className={`hp-glow ${cls}`} cx={x} cy={y} r={r} fill="url(#hp-bokeh)" style={{ mixBlendMode: "screen" }} />;
}

/** The Halloween letter: a blank notepad among autumn leaves, candles and an old book, in candle light. */
export function HalloweenLetter() {
  usePreload();
  return (
    <svg className="ac-art" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <style>{STYLE}</style>
      <defs>
        <radialGradient id="hp-bokeh">
          <stop offset="0" stopColor="#fff0c4" stopOpacity="0.85" />
          <stop offset="0.35" stopColor="#ffb85a" stopOpacity="0.42" />
          <stop offset="1" stopColor="#ff8a2a" stopOpacity="0" />
        </radialGradient>
        {/* A paper-toned wash behind the words, so the soft shadows on the pad never cross the text. */}
        <radialGradient id="hp-calm" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#efe7dc" stopOpacity="0.72" />
          <stop offset="0.6" stopColor="#efe7dc" stopOpacity="0.42" />
          <stop offset="1" stopColor="#efe7dc" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hp-warm" cx="0.62" cy="0.04" r="0.7">
          <stop offset="0" stopColor="#ffcf8a" stopOpacity="0.22" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <image href={`${PHOTO}/letter-wish.webp`} x="0" y="0" width="90" height="160" preserveAspectRatio="xMidYMid slice" />
      <ellipse cx="51" cy="68" rx="40" ry="19" fill="url(#hp-calm)" />
      <rect width="90" height="160" fill="url(#hp-warm)" style={{ mixBlendMode: "screen" }} />
      {/* The two candle flames at the top, and warm light at the edges of the table, never over the paper. */}
      <Glow x={28.4} y={3.5} r={6.5} />
      <Glow x={46} y={1} r={5} cls="hp-glow-2" />
      <Glow x={86} y={8} r={6} cls="hp-glow-3" />
      <Glow x={3} y={118} r={6} cls="hp-glow-2" />
      <Glow x={84} y={152} r={7} />
    </svg>
  );
}

/**
 * Stylized blood running down from the top of the frame: one wavy band, smooth drips with round beads,
 * no gore. Every drip ends above y 40 (scene units), clear of the Ghost_Text around y 42 %.
 */
const DRIPS: Array<{ x: number; len: number; w: number; cls: string }> = [
  { x: 6, len: 22, w: 1.7, cls: "" },
  { x: 13, len: 9, w: 1.2, cls: "hp-drip-3" },
  { x: 24, len: 31, w: 1.9, cls: "hp-drip-2" },
  { x: 37, len: 12, w: 1.3, cls: "" },
  { x: 49, len: 6, w: 1.1, cls: "hp-drip-3" },
  { x: 58, len: 25, w: 1.7, cls: "hp-drip-2" },
  { x: 71, len: 14, w: 1.4, cls: "" },
  { x: 83, len: 34, w: 2, cls: "hp-drip-2" },
];
/** The bottom of the band at x, a gentle wave so the drips seem to grow out of it. */
const bandY = (x: number) => 2.6 + Math.sin(x * 0.31) * 0.9 + Math.sin(x * 0.11 + 1) * 0.7;
const r2 = (n: number) => Math.round(n * 100) / 100;
const BAND = `M-2 -2H92V${r2(bandY(92))}${Array.from({ length: 24 }, (_, i) => {
  const x = 92 - (i + 1) * 4;
  return `L${x} ${r2(bandY(x))}`;
}).join("")}Z`;
/**
 * The same letter at night: the table drained and cold, cobwebs over everything, blood running down the
 * page. The Ghost_Text sits where the Sender placed the opening text; the drips stop above it.
 */
export function HalloweenDarkLetter() {
  return (
    <svg className="ac-art" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <style>{STYLE}</style>
      <defs>
        <radialGradient id="hp-dusk" cx="0.55" cy="0.45" r="0.75">
          <stop offset="0.45" stopColor="#1a0306" stopOpacity="0" />
          <stop offset="1" stopColor="#0a0103" stopOpacity="0.85" />
        </radialGradient>
        <linearGradient id="hp-blood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5e0609" />
          <stop offset="0.6" stopColor="#8e0d12" />
          <stop offset="1" stopColor="#a8141a" />
        </linearGradient>
        <radialGradient id="hp-ember-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ff5a1e" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ff5a1e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <image href={`${PHOTO}/letter-dread.webp`} x="0" y="0" width="90" height="160" preserveAspectRatio="xMidYMid slice" />
      {/* A deep red-black vignette, then a real cobweb photo laid over with screen, like the garden twins. */}
      <rect width="90" height="160" fill="#3a0a10" opacity="0.28" style={{ mixBlendMode: "multiply" }} />
      <rect width="90" height="160" fill="url(#hp-dusk)" />
      <image href={`${PHOTO}/web.webp`} x="-18" y="-22" width="126" height="84" preserveAspectRatio="xMidYMid slice" opacity="0.55" style={{ mixBlendMode: "screen" }} />
      <image href={`${PHOTO}/web.webp`} x="-30" y="104" width="96" height="64" preserveAspectRatio="xMidYMid slice" opacity="0.35" style={{ mixBlendMode: "screen" }} />
      {/* The candles are out; only an ember is left where a flame was. */}
      <circle className="hp-ember" cx="28.4" cy="4" r="4" fill="url(#hp-ember-glow)" style={{ mixBlendMode: "screen" }} />
      {/* Blood seeping in from the top of the frame, and the drips that run from it. */}
      <path d={BAND} fill="url(#hp-blood)" opacity="0.92" />
      {DRIPS.map((d) => {
        const top = bandY(d.x) - 0.5;
        const end = top + d.len;
        return (
          <g key={d.x}>
            <path className={`hp-drip ${d.cls}`} d={`M${d.x} ${r2(top)}V${r2(end)}`} pathLength={1} stroke="#8e0d12" strokeWidth={d.w} strokeLinecap="round" fill="none" />
            <ellipse className="hp-bead" cx={d.x} cy={r2(end + d.w * 0.45)} rx={r2(d.w * 0.75)} ry={r2(d.w * 0.95)} fill="#a8141a" />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * The thing that lunges from the letter: a real carved jack-o'-lantern, close, lit from inside, graded
 * black and ember red like the Christmas Santa scare. The candle flares behind its carved eyes and grin
 * in code. A pumpkin, not a person; no wounds.
 */
export function HalloweenScare() {
  return (
    <svg className="ac-scare-art" viewBox="0 0 100 130" aria-hidden="true">
      <style>{STYLE}</style>
      <defs>
        <radialGradient id="hp-fade" cx="0.52" cy="0.5" r="0.56">
          <stop offset="0.7" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <mask id="hp-edge" maskContentUnits="userSpaceOnUse">
          <rect width="100" height="130" fill="url(#hp-fade)" />
        </mask>
        <radialGradient id="hp-iris">
          <stop offset="0" stopColor="#fff2c8" />
          <stop offset="0.3" stopColor="#ffb04a" />
          <stop offset="0.65" stopColor="#ff3a12" stopOpacity="0.8" />
          <stop offset="1" stopColor="#ff3a12" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hp-halo">
          <stop offset="0" stopColor="#ff4a1a" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ff4a1a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <image href={`${PHOTO}/scare.webp`} x="0" y="0" width="100" height="130" mask="url(#hp-edge)" />
      {/* The candle inside flares up behind the carved eyes and grin (positions measured on scare.webp). */}
      <g className="hp-eyes" style={{ mixBlendMode: "screen" }}>
        <circle cx="58" cy="41" r="12" fill="url(#hp-halo)" />
        <circle cx="73" cy="37" r="9" fill="url(#hp-halo)" />
        <ellipse cx="62" cy="77" rx="21" ry="9" fill="url(#hp-halo)" />
        <circle className="hp-ember" cx="58.5" cy="40" r="3.8" fill="url(#hp-iris)" />
        <circle className="hp-ember" cx="74" cy="36" r="3" fill="url(#hp-iris)" />
      </g>
    </svg>
  );
}
