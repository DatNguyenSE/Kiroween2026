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

/* ---------- The dark twin (Dread, after the burn) ---------- */

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The pumpkins of the cute letter, rotted: sagging, caved in on one side, mould, a slack jagged grin. */
function RottenPumpkin({ x, y, s, ember = false }: { x: number; y: number; s: number; ember?: boolean }) {
  const hole = ember ? "url(#hd-ember)" : "#0a0403";
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-.4-7.2c.4-2.6 2.4-4 4.8-3.6-1.8.8-2.8 2-3.2 3.8Z" fill="#1d140c" />
      <path d="M4.4-10.8c1.4.2 2 1.4 1.4 2.6" stroke="#1d140c" strokeWidth="0.5" fill="none" />
      <ellipse cx="-6.4" cy="1.4" rx="6.6" ry="7" fill="#552610" />
      <ellipse cx="6.4" cy="1.8" rx="6.4" ry="6.6" fill="#4b210d" />
      <ellipse cx="0" cy="1" rx="7.2" ry="7.9" fill="#663114" />
      {/* the side that caved in */}
      <path d="M5.2-5.4c3.6 1.8 4.6 6.6 2.4 10.6-1-3.2-2.8-5.4-5.2-6.6Z" fill="#241005" />
      <path d="M0-6.8V8.8M-6-6c-2 4.6-2 9.6 0 14M6-5.6c2 4.4 2 9 0 13" stroke="#331606" strokeWidth="0.6" fill="none" opacity="0.8" />
      <ellipse cx="-7.4" cy="-1.4" rx="2.3" ry="1.4" fill="#4d5a3c" opacity="0.75" />
      <circle cx="-5.4" cy="-2.8" r="0.6" fill="#6f7f50" opacity="0.7" />
      <ellipse cx="3.8" cy="6.2" rx="1.8" ry="1" fill="#4d5a3c" opacity="0.6" />
      {/* drooping eyes and a sagging jagged grin */}
      <path d="M-6.2-2.4l3.8 1.2-2.8 2.6ZM6.2-2.4l-3.8 1.2 2.8 2.6Z" fill={hole} />
      <path d="M-5.6 3l1.6 1.6 1.4-1.2 1.3 1.6L0 3.4l1.3 1.6 1.4-1.2L4.4 5.4 5.4 3c-.6 3-2.6 4.6-5.4 4.6S-5 6-5.6 3Z" fill="#0a0403" />
      <path d="M-2.6 7.4c.2 1.4 0 2.8-.4 4" stroke="#6e0a10" strokeWidth="0.9" strokeLinecap="round" />
      <circle cx="-3" cy="12" r="0.7" fill="#6e0a10" />
    </g>
  );
}

/** The friendly ghosts, now torn grey rags with hollow eyes. */
function TornGhost({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity="0.4">
      <path d="M-8 4c0-9 3-14 8-14s8 5 8 14v8.6l-1.8-3.4-1.4 4.4-2-3.8-.8 4.6-1.6-4-1.8 3.4-1.2-4.6-1.8 3.8Z" fill="#5a5260" />
      <path d="M2.6 4.2l1.8.6-.4 2-1.6-.8ZM-5 7.4l1 .4-.2 1.4-1-.6Z" fill="#120a0c" />
      <ellipse cx="-3" cy="-1.2" rx="1.4" ry="2.5" fill="#050203" />
      <ellipse cx="3" cy="-1.2" rx="1.4" ry="2.5" fill="#050203" />
      <ellipse cx="0" cy="4" rx="1.1" ry="1.9" fill="#050203" />
    </g>
  );
}

/** The bat garland's bats, with red eyes. `hang` turns the bat upside down from its feet. */
function DarkBat({ x, y, s, hang = false }: { x: number; y: number; s: number; hang?: boolean }) {
  return (
    <g transform={hang ? `translate(${x} ${y + 4 * s}) scale(${s} ${-s})` : `translate(${x} ${y}) scale(${s})`}>
      <path
        d="M0 0c-1.4-1.6-3.6-2-5.6-1.4 1 .6 1.4 1.6 1.2 2.6-1.4-.6-3-.4-4.2.4 1.6.2 2.8 1 3.4 2.2C-3.6 2.6-1.4 2.8 0 4c1.4-1.2 3.6-1.4 5.2-.2.6-1.2 1.8-2 3.4-2.2-1.2-.8-2.8-1-4.2-.4-.2-1 .2-2 1.2-2.6C3.6-2 1.4-1.6 0 0Z"
        fill="#130a11"
      />
      <circle cx="-0.6" cy="1.3" r="0.36" fill="#d41a22" />
      <circle cx="0.6" cy="1.3" r="0.36" fill="#d41a22" />
    </g>
  );
}

/** A corner web: threads from the corner (cx, cy) between two angles, joined by sagging rings. */
function cornerWeb(cx: number, cy: number, r: number, from: number, to: number): string {
  const spokes = 5;
  const rings = [0.34, 0.62, 0.9];
  const pt = (rad: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return [r2(cx + rad * Math.cos(a)), r2(cy + rad * Math.sin(a))];
  };
  const angles = Array.from({ length: spokes }, (_, i) => from + ((to - from) * i) / (spokes - 1));
  let d = angles.map((a) => `M${cx} ${cy}L${pt(r, a).join(" ")}`).join("");
  for (const k of rings) {
    const p0 = pt(r * k, angles[0]);
    d += `M${p0.join(" ")}`;
    for (let i = 1; i < spokes; i++) {
      const mid = pt(r * k * 0.8, (angles[i - 1] + angles[i]) / 2);
      d += `Q${mid.join(" ")} ${pt(r * k, angles[i]).join(" ")}`;
    }
  }
  return d;
}

/** Fixed ash flecks, so every render matches. */
const ASH: Array<[number, number, number]> = [
  [21, 40, 0.8],
  [62, 58, 0.6],
  [33, 113, 0.7],
  [71, 86, 0.9],
  [53, 33, 0.5],
  [15, 120, 0.7],
  [58, 104, 0.5],
  [27, 70, 0.4],
  [66, 120, 0.6],
];

/**
 * The cute Halloween letter gone wrong, for the Halloween Dread card (36.4): torn, charred paper with a
 * burned corner, the bat garland snapped, the pumpkins rotted, the ghosts torn to rags, webs and a spider,
 * three bloody claw marks and drips from the frame. Same layout and 90 x 160 viewBox as HalloweenLetter, so
 * the Ghost_Text sits where the Sender placed the opening text; the middle of the page stays clear.
 */
export function HalloweenDarkLetter() {
  return (
    <svg className="ac-art" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="hd-paper" cx="0.5" cy="0.42" r="0.8">
          <stop offset="0" stopColor="#2b171d" />
          <stop offset="0.6" stopColor="#170b10" />
          <stop offset="1" stopColor="#070304" />
        </radialGradient>
        <radialGradient id="hd-ember" cx="0.5" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#ff8a3a" />
          <stop offset="0.55" stopColor="#a8240a" />
          <stop offset="1" stopColor="#1a0503" />
        </radialGradient>
        <radialGradient id="hd-scorch" cx="0.5" cy="0.45" r="0.62">
          <stop offset="0.7" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.7" />
        </radialGradient>
      </defs>
      {/* torn paper with a burned-away corner at the bottom left */}
      <path
        id="hd-edge"
        d="M9.4 17.2L13 16.2 16.4 17.6 20 16.4 24.6 17.4 28 15.8 31.4 17 36 16.2 39.6 17.8 43 16.4 47.4 17.2 51 15.9 55.6 17.4 59 16.6 62.4 18 66 16.4 70.6 17.2 74 16 77.6 17.4 80.6 16.8 81.4 21 80.2 26 81.6 31 80.4 37 81.8 43 80.6 49 81.4 55 80.2 61 81.6 67 80.6 73 81.8 79 80.4 85 81.2 91 80.8 95.4 73.6 99.6 76.4 101.2 72.8 103 80.6 106.4 81.6 111 80.4 117 81.8 123 80.6 129 81.4 135 80.2 140 81 143.4 77 144.6 73.4 143.2 69 144.8 65.6 143.4 61 145 57.4 143.6 53 144.6 49.4 143 45 144.8 41 143.4 37.4 145 33 143.6 29.6 144.8 25.4 142.6 21.6 141.8 18.4 139 15 138 12.6 134.6 9.8 131.6 8.4 128 9.8 122 8.6 116 10 110 8.2 104 9.6 98 8.4 92 9.8 86 8.6 80 10 74 8.4 68 9.8 62 8.6 56 10 50 8.4 44 9.8 38 8.6 32 10 26 8.8 21Z"
        fill="url(#hd-paper)"
      />
      <use href="#hd-edge" fill="url(#hd-scorch)" />
      <use href="#hd-edge" fill="none" stroke="#2a120c" strokeWidth="1.3" />
      {/* embers still creeping along the burned corner */}
      <path d="M33 143.6L29.6 144.8 25.4 142.6 21.6 141.8 18.4 139 15 138 12.6 134.6 9.8 131.6 8.4 128" fill="none" stroke="#ff7a2a" strokeWidth="1.6" opacity="0.16" />
      <path d="M33 143.6L29.6 144.8 25.4 142.6 21.6 141.8 18.4 139 15 138 12.6 134.6 9.8 131.6 8.4 128" fill="none" stroke="#d4561c" strokeWidth="0.45" opacity="0.75" />
      {/* the dashed frame, broken and dried to the colour of old blood */}
      <rect x="13" y="20" width="64" height="120" rx="1.6" fill="none" stroke="#5a1414" strokeWidth="0.55" strokeDasharray="6 2 1 3 9 2 2 4" opacity="0.8" />

      {/* blood smeared along the top of the frame, running down in drips that taper and bead */}
      <path d="M24 19.4C30 18.8 36 20 42 19.2S56 19.6 62 19 68 19.8 70 19.6L70 20.6C64 21.4 58 20.6 50 21.2S34 20.8 24 20.8Z" fill="#6e0a10" />
      {[
        [27.6, 6.4, 1.1],
        [33.8, 10.6, 1.3],
        [41.2, 4.2, 0.9],
        [55.8, 8.2, 1.1],
        [63, 12.4, 1.4],
      ].map(([x, len, w]) => (
        <g key={x} fill="#7a0d12">
          <path d={`M${r2(x - w)} 20.4C${r2(x - w * 0.5)} 21 ${r2(x - w * 0.42)} ${r2(20 + len * 0.6)} ${r2(x - w * 0.42)} ${r2(20 + len)}H${r2(x + w * 0.42)}C${r2(x + w * 0.42)} ${r2(20 + len * 0.6)} ${r2(x + w * 0.5)} 21 ${r2(x + w)} 20.4Z`} />
          <circle cx={x} cy={r2(20 + len + w * 0.2)} r={r2(w * 0.62)} />
        </g>
      ))}

      {/* the bat garland: snapped in the middle, one end hangs down with a bat on it */}
      <path d="M13 28q16 7 32 0" stroke="#4a3a52" strokeWidth="0.4" fill="none" />
      <path d="M45 28q3.4 2 6.6 2.4M51.6 30.4l.8.6M51.6 30.4l.6-.8" stroke="#4a3a52" strokeWidth="0.35" fill="none" />
      <path d="M77 28c.6 4-.6 9.4-2.6 15.4" stroke="#4a3a52" strokeWidth="0.4" fill="none" />
      <DarkBat x={21} y={30} s={0.9} />
      <DarkBat x={45} y={27.5} s={1.05} />
      <DarkBat x={74.4} y={43.2} s={0.85} hang />

      {/* webs in two corners and a spider let down on a thread */}
      <path d={cornerWeb(77, 20, 15, 90, 180)} stroke="#a59aae" strokeWidth="0.22" fill="none" opacity="0.5" />
      <path d={cornerWeb(77, 140, 12, 180, 270)} stroke="#a59aae" strokeWidth="0.22" fill="none" opacity="0.45" />
      <path d="M67.6 27.6V37.4" stroke="#a59aae" strokeWidth="0.2" opacity="0.6" />
      <g fill="#0d0608" stroke="#0d0608" strokeLinecap="round">
        <path d="M66.6 38.4l-2.6-1.6-1 1.4M66.4 39.4l-2.8-.2-1.2 1.6M66.6 40.4l-2.4 1.4-.4 1.8M67 41.2l-1.4 2.2.2 1.6M68.6 38.4l2.6-1.6 1 1.4M68.8 39.4l2.8-.2 1.2 1.6M68.6 40.4l2.4 1.4.4 1.8M68.2 41.2l1.4 2.2-.2 1.6" strokeWidth="0.35" fill="none" />
        <circle cx="67.6" cy="38.2" r="1" stroke="none" />
        <ellipse cx="67.6" cy="40.8" rx="1.7" ry="2.1" stroke="none" />
      </g>
      <path d="M67.1 40.2h1l-.5.6.5.6h-1l.5-.6Z" fill="#b3191f" />

      {/* the ghosts, torn to rags */}
      <TornGhost x={18} y={52} s={0.85} />
      <TornGhost x={72} y={96} s={0.75} />

      {/* three claw marks raked down the left of the page, one for each knock */}
      {["M15.6 96.4c1 6 2.2 12 4 18.4", "M19.6 95.6c1 6.2 2 12 3.6 18", "M23.6 96.6c.8 5.6 1.8 10.8 3 16"].map((d) => (
        <g key={d} fill="none" strokeLinecap="round">
          <path d={d} stroke="#6e0a10" strokeWidth="1.7" opacity="0.9" />
          <path d={d} stroke="#050203" strokeWidth="0.55" />
        </g>
      ))}
      <path d="M23.2 113.6c.2 1.8 0 3.4-.2 5" stroke="#6e0a10" strokeWidth="0.9" strokeLinecap="round" />
      <circle cx="23" cy="119.2" r="0.75" fill="#6e0a10" />

      {/* crushed candy corn, a pool under the pumpkins, and the rotted pumpkins */}
      {[
        [20, 131, -20],
        [70, 133, 25],
        [56, 140, -8],
      ].map(([x, y, r]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${r})`} opacity="0.8">
          <path d="M-2.4 2.2L-.4-3.4 2.2 2.4Q0 3.2-2.4 2.2Z" fill="#4a4038" />
          <path d="M-1.6.4L-.4-3.4 1.4.4Z" fill="#5e3a1e" />
          <path d="M-.6-1L.6 1.6" stroke="#120a08" strokeWidth="0.3" />
        </g>
      ))}
      <ellipse cx="47" cy="139.4" rx="15" ry="2.4" fill="#3e0508" opacity="0.85" />
      <RottenPumpkin x={28} y={128.6} s={0.95} />
      <RottenPumpkin x={48} y={131.4} s={1.2} ember />
      <RottenPumpkin x={66} y={129.4} s={0.85} />

      {/* ash on the page */}
      {ASH.map(([x, y, s], i) => (
        <path key={i} d={`M${x} ${y}l${s} ${-s * 0.4} ${s * 0.6} ${s * 0.9}-${s * 1.2} ${s * 0.3}Z`} fill="#6a615e" opacity="0.5" />
      ))}
    </svg>
  );
}

/** Mirror a path drawn on the left half of the 100-wide scare box onto the right half. */
function mirrorX(points: Array<[number, number]>): Array<[number, number]> {
  return points.map(([x, y]) => [r2(100 - x), y]);
}
const poly = (points: Array<[number, number]>) => `M${points.map((p) => p.join(" ")).join("L")}Z`;

/** Jagged teeth carved into the grin: three points each, hanging from the top lip or rising from the bottom. */
const TEETH_TOP: Array<Array<[number, number]>> = [
  [
    [28.2, 60.6],
    [33.6, 62.8],
    [30.6, 68.6],
  ],
  [
    [38.6, 63.8],
    [44.4, 64.8],
    [41.2, 71.2],
  ],
];
const TEETH_BOTTOM: Array<Array<[number, number]>> = [
  [
    [32.2, 72.6],
    [38.8, 74.8],
    [35.8, 67.6],
  ],
  [
    [46.6, 75.8],
    [53.4, 75.8],
    [50, 68.2],
  ],
];
/** A cloth hand with claw tips: four tapered fingers and a thumb from the palm, left side. */
const FINGERS: Array<Array<[number, number]>> = [
  [
    [12.6, 92.4],
    [7.6, 84.6],
    [8.4, 84],
    [15.2, 90.4],
  ],
  [
    [14.4, 89.6],
    [9.8, 76.6],
    [10.8, 76.2],
    [17, 88.2],
  ],
  [
    [16.8, 88.2],
    [14.6, 72.6],
    [15.6, 72.6],
    [19.4, 87.8],
  ],
  [
    [19.4, 88.4],
    [20.4, 74.4],
    [21.4, 75],
    [21.8, 89.4],
  ],
  [
    [21.6, 92],
    [27.4, 83.4],
    [27.8, 84.4],
    [23.2, 94.4],
  ],
];
const CLAWS: Array<[number, number]> = [
  [7.9, 84.3],
  [10.2, 76.4],
  [15.1, 72.5],
  [20.9, 74.6],
  [27.6, 83.8],
];

/** The left hand and its torn sleeve. The right one is the same drawing mirrored by its parent group. */
function ScareHand() {
  return (
    <g>
      <path d="M31 76C24 78 18.4 84 15.6 90.6L13.6 96.6 16.8 95 18 99.6 20.4 95.6 23.6 98.6C25 93 28.4 88.4 33.6 86Z" fill="url(#hs-sleeve)" />
      <path d="M18.6 95.8l1.8-.2M22.4 97.4l.4-1.6" stroke="#6e6758" strokeWidth="0.4" />
      <ellipse cx="17.4" cy="91.6" rx="5.6" ry="4.6" fill="#c3baa6" />
      {FINGERS.map((f, i) => (
        <path key={i} d={poly(f)} fill={i % 2 ? "#b4ab97" : "#c9c0ac"} stroke={i % 2 ? "#b4ab97" : "#c9c0ac"} strokeWidth="0.7" strokeLinejoin="round" />
      ))}
      {CLAWS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="0.8" fill="#2a1410" />
      ))}
      <path d="M13.4 91.6c2.4-1.2 5.4-1.4 8.4-.2" stroke="#8c8371" strokeWidth="0.6" fill="none" />
    </g>
  );
}

/**
 * The figure that lunges from the burned Halloween letter (36.3): a ghost in a tattered sheet with a
 * carved pumpkin for a head, reaching out with both cloth hands. Hollow eyes with ember pupils, a jagged
 * grin lit from inside, stylized blood running from the grin. No wounds. Same 100 x 130 viewBox as
 * ChristmasScare.
 */
export function HalloweenScare() {
  const flesh = "#f2b86c";
  return (
    <svg className="ac-scare-art" viewBox="0 0 100 130" aria-hidden="true">
      <defs>
        <radialGradient id="hs-aura" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ff6a1a" stopOpacity="0.4" />
          <stop offset="0.6" stopColor="#ff6a1a" stopOpacity="0.12" />
          <stop offset="1" stopColor="#ff6a1a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hs-skin" cx="0.42" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#e07a30" />
          <stop offset="0.5" stopColor="#b04c18" />
          <stop offset="1" stopColor="#4e1a07" />
        </radialGradient>
        <radialGradient id="hs-rib" cx="0.5" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#b8561c" />
          <stop offset="0.6" stopColor="#7a2c0c" />
          <stop offset="1" stopColor="#2e0e04" />
        </radialGradient>
        <radialGradient id="hs-fire" cx="0.5" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.3" stopColor="#ffc04a" />
          <stop offset="0.65" stopColor="#f0601a" />
          <stop offset="1" stopColor="#7a1606" />
        </radialGradient>
        <radialGradient id="hs-eye" cx="0.5" cy="0.55" r="0.62">
          <stop offset="0" stopColor="#000" />
          <stop offset="0.62" stopColor="#0a0000" />
          <stop offset="0.86" stopColor="#5a0a04" />
          <stop offset="1" stopColor="#ff7a1a" />
        </radialGradient>
        <linearGradient id="hs-sheet" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ddd3c0" />
          <stop offset="0.55" stopColor="#a49b88" />
          <stop offset="1" stopColor="#4c463c" />
        </linearGradient>
        <linearGradient id="hs-sleeve" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c7bea9" />
          <stop offset="1" stopColor="#8a826f" />
        </linearGradient>
        <radialGradient id="hs-sheet-glow" cx="0.5" cy="0.05" r="0.7">
          <stop offset="0" stopColor="#ff8a2a" stopOpacity="0.4" />
          <stop offset="1" stopColor="#ff8a2a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill="url(#hs-aura)" />

      {/* the tattered sheet hanging from under the head */}
      <path
        id="hs-body"
        d="M28 62C20 74 16 92 14 110L11 128 18 121 22 130 28 120 33 129 39 121 44 130 50 121 56 130 61 121 67 129 72 120 78 130 82 121 89 128 86 110C84 92 80 74 72 62Z"
        fill="url(#hs-sheet)"
      />
      <use href="#hs-body" fill="url(#hs-sheet-glow)" />
      <path d="M38 76C35 92 33 108 31 124M50 80V124M62 76C65 92 67 108 69 124" stroke="#5e574b" strokeWidth="1.1" fill="none" opacity="0.55" />
      <path d="M44 80C43 96 42 110 41 122M56 80C57 96 58 110 59 122" stroke="#efe6d2" strokeWidth="0.6" fill="none" opacity="0.35" />
      <path d="M29 110l2.4-1.6 1 2.8-2.6.6ZM63.6 103l2-.4.4 2.4-2.2-.2Z" fill="#1a1512" />

      {/* both hands raised beside the head, reaching for the viewer; the arms go behind the head */}
      {/* fingertips stay inside x 8 to 92, so the 1.22 lunge scale (animated-card.css) never crops them */}
      <g transform="translate(0.5 -16.6) scale(1.12)">
        <ScareHand />
      </g>
      <g transform="translate(99.5 -16.6) scale(-1.12 1.12)">
        <ScareHand />
      </g>

      {/* the pumpkin head: five ribs, a rotting patch, a crack */}
      <ellipse cx="30" cy="46" rx="14" ry="22" fill="url(#hs-rib)" />
      <ellipse cx="70" cy="46" rx="14" ry="22" fill="url(#hs-rib)" />
      <ellipse cx="39.5" cy="45.5" rx="14.5" ry="24.5" fill="url(#hs-skin)" />
      <ellipse cx="60.5" cy="45.5" rx="14.5" ry="24.5" fill="url(#hs-skin)" />
      <ellipse cx="50" cy="45" rx="14" ry="25.5" fill="url(#hs-skin)" />
      <path d="M40 22C34 34 34 58 40 70M60 22C66 34 66 58 60 70M28 26C22 36 22 56 28 66M72 26C78 36 78 56 72 66" stroke="#4a1806" strokeWidth="0.8" fill="none" opacity="0.7" />
      <path d="M24 34C27 26 34 21 42 20" stroke="#f6b06a" strokeWidth="0.8" fill="none" opacity="0.45" strokeLinecap="round" />
      <ellipse cx="21.6" cy="55" rx="3" ry="2.2" fill="#3a1404" opacity="0.65" />
      <circle cx="23.4" cy="53.4" r="0.8" fill="#5f6a42" opacity="0.8" />
      <circle cx="20.4" cy="56.6" r="0.5" fill="#5f6a42" opacity="0.8" />
      <ellipse cx="75" cy="30" rx="2.6" ry="1.6" fill="#3a1404" opacity="0.6" />
      <path d="M66 21l1.6 4.4-2 3 2.6 4.6" stroke="#2a0a02" strokeWidth="0.7" fill="none" />

      {/* a gnarled stem and a curling vine */}
      <path d="M46 23C45 15 47 9 52 5.4 55 3.6 58.4 4.6 59.4 7 55.6 7.6 53.2 11.6 53.4 16.6 53.4 19.4 54.2 21.6 55.2 23.4Z" fill="#2f3418" />
      <path d="M48.4 20C48 14 49.6 9.6 53 7" stroke="#4e5528" strokeWidth="0.6" fill="none" />
      <path d="M53.6 10c4-3.4 9.6-2.4 10.6 1.6.8 3.2-2.4 5-4.4 3.4" stroke="#3a4a1e" strokeWidth="1.1" fill="none" strokeLinecap="round" />

      {/* hollow eyes: the cut flesh, a black void, an ember far inside */}
      <path d="M23 33.6L44.6 41.6C43.4 46.4 40.6 50.4 36.2 51.4 29.6 52.6 24.6 45 23 33.6Z" fill={flesh} />
      <path d="M77 33.6L55.4 41.6C56.6 46.4 59.4 50.4 63.8 51.4 70.4 52.6 75.4 45 77 33.6Z" fill={flesh} />
      <path d="M25.6 36.4L42 42.6C41 46 38.8 48.8 35.6 49.4 30.6 50.2 26.8 44.6 25.6 36.4Z" fill="url(#hs-eye)" />
      <path d="M74.4 36.4L58 42.6C59 46 61.2 48.8 64.4 49.4 69.4 50.2 73.2 44.6 74.4 36.4Z" fill="url(#hs-eye)" />
      <circle cx="35.2" cy="45" r="3.6" fill="#ff5a1a" opacity="0.4" />
      <circle cx="64.8" cy="45" r="3.6" fill="#ff5a1a" opacity="0.4" />
      <circle cx="35.2" cy="45" r="1.6" fill="#ffe08a" />
      <circle cx="64.8" cy="45" r="1.6" fill="#ffe08a" />
      {/* the nose */}
      <path d="M45.4 50.6H54.6L50 57.4Z" fill={flesh} />
      <path d="M46.8 51.4H53.2L50 56Z" fill="#120404" />

      {/* the grin: cut flesh, fire inside, jagged teeth */}
      <path d="M19 54.6C29 62.6 41 64.6 50 63.6 59 64.6 71 62.6 81 54.6 78.6 67.4 66.6 77.6 50 78.4 33.4 77.6 21.4 67.4 19 54.6Z" fill={flesh} />
      <path d="M22.2 57.4C31 63.8 41.2 66.2 50 65.6 58.8 66.2 69 63.8 77.8 57.4 74.8 67.6 64.4 75.4 50 76 35.6 75.4 25.2 67.6 22.2 57.4Z" fill="url(#hs-fire)" />
      {[...TEETH_TOP, ...TEETH_TOP.map(mirrorX), ...TEETH_BOTTOM, ...TEETH_BOTTOM.slice(0, 1).map(mirrorX)].map((t, i) => (
        <path key={i} d={poly(t)} fill="#eaa75c" stroke="#9a5a22" strokeWidth="0.3" strokeLinejoin="round" />
      ))}

      {/* stylized blood running from the grin */}
      <g fill="#8a0d12" stroke="#8a0d12" strokeLinecap="round">
        <path d="M33.6 75.4c.4 3.6-.2 7.4-.4 10.8" strokeWidth="2.2" fill="none" />
        <circle cx="33.2" cy="87.4" r="1.7" stroke="none" />
        <path d="M63.8 76c.2 2.6-.2 5 0 7.4" strokeWidth="1.8" fill="none" />
        <circle cx="63.8" cy="84.6" r="1.4" stroke="none" />
        <path d="M47.8 78.2c0 1.8 0 3.2-.2 4.6" strokeWidth="1.3" fill="none" />
        <path d="M78.6 58c2 1 3 3 2.6 5.4-1-1.4-2-2.2-3.4-2.4Z" stroke="none" />
      </g>


    </svg>
  );
}
