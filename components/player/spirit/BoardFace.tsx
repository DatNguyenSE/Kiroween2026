"use client";

/**
 * The engraved face of the spirit board, drawn in SVG over the wood photograph: the burned edge, a carved
 * double border, scratches, the sun over YES, the blood moon over NO, two arcs of letters, the numbers and
 * GOODBYE. Pure picture, hidden from assistive technology; the letter buttons sit on top of it.
 * Rendered twice: once as the board, once inside the planchette's glass eye (magnified). Phones render it once.
 */
import { useId, type CSSProperties } from "react";
import type { BoardLayout } from "./layout";

/** Deterministic scratches, so the board looks the same on the server, the client and in the lens. */
function scratches(h: number, seed: number): Array<[number, number, number, number, number]> {
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const out: Array<[number, number, number, number, number]> = [];
  for (let i = 0; i < 34; i++) {
    const x = 60 + rnd() * 880;
    const y = 60 + rnd() * (h - 120);
    const len = 30 + rnd() * 170;
    const a = -0.6 + rnd() * 0.5 + (rnd() < 0.3 ? Math.PI / 2.4 : 0);
    out.push([x, y, x + Math.cos(a) * len, y + Math.sin(a) * len, rnd()]);
  }
  return out;
}

function sunRays(cx: number, cy: number, r: number): string {
  const n = 16;
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const long = i % 2 === 0;
    const r0 = r * 0.6;
    const r1 = r * (long ? 1 : 0.82);
    const w = (Math.PI / n) * 0.55;
    const p = (rr: number, aa: number) => `${(cx + Math.cos(aa) * rr).toFixed(1)},${(cy + Math.sin(aa) * rr).toFixed(1)}`;
    d += `M${p(r0, a - w)} Q${p((r0 + r1) / 2, a + w * 0.6)} ${p(r1, a)} Q${p((r0 + r1) / 2, a - w * 0.6)} ${p(r0, a + w)}Z`;
  }
  return d;
}

export function BoardFace({
  layout,
  className,
  style,
  variant = "table",
  lite = false,
}: {
  layout: BoardLayout;
  className?: string;
  style?: CSSProperties;
  /** "lid": carved deeper and burned into the dark wood of a gift box lid (no candle light of its own). */
  variant?: "table" | "lid";
  /** Phones: no per-glyph roughening or inset shadow (dozens of SVG filters), so the board stays smooth. */
  lite?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const { h } = layout;
  const id = (n: string) => `${n}-${uid}`;
  const roughF = lite ? undefined : `url(#${id("rough")})`;
  const insetF = lite ? undefined : `url(#${id("inset")})`;
  const lid = variant === "lid";
  const ink = lid ? "#0d0502" : "#170a05";
  const lift = lid ? "rgba(255, 206, 150, 0.16)" : "rgba(255, 214, 168, 0.2)";
  const font = `"IM Fell English", Georgia, serif`;
  const depth = lid ? 3.6 : 2.6;
  // Lid: every glyph sits in a scorched halo, as if the letters were burned in with a hot iron.
  const scorch = (x: number, y: number, size: number, text: string, rot = 0, spacing = 0, key?: string) => (
    <text
      key={key}
      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(2)})`}
      y={size * 0.36}
      textAnchor="middle"
      fontSize={size}
      fontFamily={font}
      letterSpacing={spacing}
      fill="#1a0803"
      stroke="#1a0803"
      strokeWidth={size * 0.2}
      strokeLinejoin="round"
    >
      {text}
    </text>
  );
  // A burned-gold inlay sunk into the wood: a dark cut around it, a pale lip under it, and a dark inner
  // shadow along its top edge. At least 3:1 against the wood for the large glyphs.
  const carved = (x: number, y: number, size: number, text: string, rot = 0, spacing = 0, key?: string, dim = false) => (
    <g key={key} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(2)})`} filter={roughF}>
      <text y={size * 0.36 + 1.8} textAnchor="middle" fontSize={size} fontFamily={font} letterSpacing={spacing} fill={lift}>
        {text}
      </text>
      <text
        y={size * 0.36}
        textAnchor="middle"
        fontSize={size}
        fontFamily={font}
        letterSpacing={spacing}
        fill={`url(#${id("inlay")})`}
        fillOpacity={dim ? 0.78 : 0.94}
        stroke={ink}
        strokeWidth={Math.max(1.6, size * 0.045)}
        strokeOpacity="0.9"
        paintOrder="stroke"
        filter={insetF}
      >
        {text}
      </text>
    </g>
  );
  const { sun, moon } = layout;
  return (
    <svg className={className} style={style} viewBox={`0 0 1000 ${h}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <filter id={id("burn")} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="3" seed="11" />
          <feDisplacementMap in="SourceGraphic" scale="46" />
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id={id("rough")}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="3" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" />
        </filter>
        {/* Old gold, worn darker at the bottom of each stroke. */}
        <linearGradient id={id("inlay")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e6c88e" />
          <stop offset="0.55" stopColor="#c9a061" />
          <stop offset="1" stopColor="#9c7440" />
        </linearGradient>
        <filter id={id("inset")} x="-10%" y="-20%" width="120%" height="140%">
          <feOffset in="SourceAlpha" dy={depth} result="down" />
          <feComposite in="SourceAlpha" in2="down" operator="out" result="edge" />
          <feGaussianBlur in="edge" stdDeviation={lid ? 1.6 : 1.3} result="soft" />
          <feComposite in="soft" in2="SourceAlpha" operator="in" result="inner" />
          <feFlood floodColor="#1a0a03" floodOpacity={lid ? 0.95 : 0.85} />
          <feComposite in2="inner" operator="in" result="shade" />
          <feMerge>
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="shade" />
          </feMerge>
        </filter>
        <radialGradient id={id("char")} cx="0.5" cy="0.48" r="0.72">
          <stop offset={lid ? "0.5" : "0.62"} stopColor="#000" stopOpacity="0" />
          {lid && <stop offset="0.8" stopColor="#1c0904" stopOpacity="0.55" />}
          <stop offset="1" stopColor="#050201" stopOpacity={lid ? 0.95 : 0.85} />
        </radialGradient>
        {lid && (
          <>
            {/* Singed wood around each burned letter: soft, uneven, darker than the grain. */}
            <filter id={id("scorch")} x="-10%" y="-10%" width="120%" height="120%">
              <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="21" result="n" />
              <feDisplacementMap in="SourceGraphic" in2="n" scale="9" result="d" />
              <feGaussianBlur in="d" stdDeviation="5" />
            </filter>
            {/* The groove for the spelled letters: dark at the top lip, a little light on the floor. */}
            <linearGradient id={id("groove")} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#020100" stopOpacity="0.9" />
              <stop offset="0.45" stopColor="#0b0402" stopOpacity="0.72" />
              <stop offset="1" stopColor="#1a0a04" stopOpacity="0.62" />
            </linearGradient>
            {/* The groove's walls: a deep shadow under the top lip. */}
            <filter id={id("groove-wall")} x="-5%" y="-30%" width="110%" height="160%">
              <feOffset in="SourceAlpha" dy="14" result="down" />
              <feComposite in="SourceAlpha" in2="down" operator="out" result="edge" />
              <feGaussianBlur in="edge" stdDeviation="8" result="soft" />
              <feComposite in="soft" in2="SourceAlpha" operator="in" result="inner" />
              <feFlood floodColor="#000" floodOpacity="0.95" />
              <feComposite in2="inner" operator="in" result="shade" />
              <feMerge>
                <feMergeNode in="SourceGraphic" />
                <feMergeNode in="shade" />
              </feMerge>
            </filter>
          </>
        )}
        <mask id={id("crescent")}>
          <circle cx={moon.x} cy={moon.y} r={moon.r} fill="#fff" />
          <circle cx={moon.x + moon.r * 0.42} cy={moon.y - moon.r * 0.18} r={moon.r * 0.86} fill="#000" />
        </mask>
      </defs>

      {/* Scorched toward the edges, then a burned, broken rim. */}
      <rect x="0" y="0" width="1000" height={h} fill={`url(#${id("char")})`} />
      <rect x="10" y="10" width="980" height={h - 20} rx="40" fill="none" stroke="#0a0402" strokeWidth={lid ? 96 : 64} filter={`url(#${id("burn")})`} />
      {lid && (
        // A second, thinner scorch line inside the rim: the iron went around twice.
        <rect x="70" y="66" width="860" height={h - 132} rx="26" fill="none" stroke="#120603" strokeOpacity="0.7" strokeWidth="22" filter={`url(#${id("burn")})`} />
      )}

      {lid && (
        <g filter={`url(#${id("scorch")})`} opacity="0.85">
          {scorch(layout.yes.x, layout.yes.y, layout.wordSize, "YES", 0, 4, "sy")}
          {scorch(layout.no.x, layout.no.y, layout.wordSize, "NO", 0, 4, "sn")}
          {layout.letters.map((g) => scorch(g.x, g.y, layout.letterSize, g.ch, g.rot, 0, `s${g.ch}`))}
          {scorch(layout.goodbye.x, layout.goodbye.y, layout.wordSize * 0.92, "GOODBYE", 0, layout.wordSize * 0.12, "sg")}
        </g>
      )}

      {layout.slot && (
        <g>
          <rect
            x={500 - layout.slot.width / 2}
            y={layout.slot.y - layout.slot.height / 2}
            width={layout.slot.width}
            height={layout.slot.height}
            rx="18"
            fill={`url(#${id("groove")})`}
            stroke={ink}
            strokeWidth="3"
            filter={`url(#${id("groove-wall")})`}
          />
          {/* The pale lip along the bottom edge of the groove. */}
          <path
            d={`M${500 - layout.slot.width / 2 + 16},${layout.slot.y + layout.slot.height / 2 + 2.5} H${500 + layout.slot.width / 2 - 16}`}
            stroke={lift}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Carved double border. */}
      <g fill="none" filter={roughF}>
        <rect x="44" y="40" width="912" height={h - 80} rx="22" stroke={ink} strokeOpacity="0.75" strokeWidth="3.2" />
        <rect x="56" y="52" width="888" height={h - 104} rx="16" stroke={ink} strokeOpacity="0.5" strokeWidth="1.4" />
      </g>

      {/* Knife scratches: pale where they cut through the varnish, dark where dirt sits in them. */}
      <g strokeLinecap="round">
        {scratches(h, layout.name === "wide" ? 7 : 97).map(([x1, y1, x2, y2, r], i) => (
          <line
            key={i}
            x1={x1.toFixed(1)}
            y1={y1.toFixed(1)}
            x2={x2.toFixed(1)}
            y2={y2.toFixed(1)}
            stroke={r < 0.55 ? "rgba(255, 226, 190, 0.13)" : "rgba(10, 4, 2, 0.45)"}
            strokeWidth={r < 0.2 ? 2 : 1}
          />
        ))}
      </g>

      {/* The sun over YES. */}
      {/* On the dark lid the sun is gold inlay like the letters; on the table board it is burned in ink. */}
      <g fill={lid ? `url(#${id("inlay")})` : ink} fillOpacity={lid ? 0.8 : 0.82} filter={roughF}>
        <path d={sunRays(sun.x, sun.y, sun.r)} stroke={lid ? ink : undefined} strokeWidth={lid ? 2 : undefined} />
        <circle cx={sun.x} cy={sun.y} r={sun.r * 0.5} fill={lid ? "#1a0a04" : "none"} stroke={ink} strokeWidth="3" />
        {/* An open eye inside the sun: the board is watching. */}
        <path
          d={`M${sun.x - sun.r * 0.36},${sun.y} Q${sun.x},${sun.y - sun.r * 0.3} ${sun.x + sun.r * 0.36},${sun.y} Q${sun.x},${sun.y + sun.r * 0.3} ${sun.x - sun.r * 0.36},${sun.y}Z`}
          fill="none"
          stroke={lid ? "#c9a061" : ink}
          strokeWidth="2.6"
        />
        <circle cx={sun.x} cy={sun.y} r={sun.r * 0.12} />
      </g>

      {/* The blood moon over NO: the one red on the board. */}
      <g filter={roughF}>
        <circle cx={moon.x} cy={moon.y} r={moon.r} fill="#4a0808" fillOpacity="0.78" mask={`url(#${id("crescent")})`} />
        <circle cx={moon.x} cy={moon.y} r={moon.r} fill="none" stroke={ink} strokeWidth="3" mask={`url(#${id("crescent")})`} />
        <circle cx={moon.x - moon.r * 0.55} cy={moon.y - moon.r * 0.05} r={moon.r * 0.07} fill={ink} />
      </g>

      {carved(layout.yes.x, layout.yes.y, layout.wordSize, "YES", 0, 4)}
      {carved(layout.no.x, layout.no.y, layout.wordSize, "NO", 0, 4)}
      {layout.letters.map((g) => carved(g.x, g.y, layout.letterSize, g.ch, g.rot, 0, g.ch))}
      {layout.digits.map((g) => carved(g.x, g.y, layout.digitSize, g.ch, 0, 0, `d${g.ch}`, true))}

      {/* GOODBYE between two carved rules. */}
      <g stroke={ink} strokeOpacity="0.7" strokeWidth="2" filter={roughF}>
        <line x1={layout.goodbye.x - layout.wordSize * 6.2} y1={layout.goodbye.y} x2={layout.goodbye.x - layout.wordSize * 3.6} y2={layout.goodbye.y} />
        <line x1={layout.goodbye.x + layout.wordSize * 3.6} y1={layout.goodbye.y} x2={layout.goodbye.x + layout.wordSize * 6.2} y2={layout.goodbye.y} />
      </g>
      {carved(layout.goodbye.x, layout.goodbye.y, layout.wordSize * 0.92, "GOODBYE", 0, layout.wordSize * 0.12, undefined, true)}
    </svg>
  );
}
