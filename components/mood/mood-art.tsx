/** Small decorative SVGs for the mood prototype. All are hidden from assistive tech. */
interface IconProps {
  size?: number;
}

const base = (size: number) => ({ width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": true, focusable: false }) as const;

export function Star({ size = 24 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path fill="currentColor" d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 7L12 17.3 5.7 20.9l1.7-7L2 9.2l7.1-.6z" />
    </svg>
  );
}

export function Heart({ size = 24 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path
        fill="currentColor"
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54z"
      />
    </svg>
  );
}

/** A drop: a candle flame in the Wish look, a blood drop in the Dread look. */
export function Drop({ size = 24 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path fill="currentColor" d="M12 2c3.5 5 6 8 6 11a6 6 0 11-12 0c0-3 2.5-6 6-11z" />
    </svg>
  );
}

export function Bat({ size = 24 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path
        fill="currentColor"
        d="M12 7.5c.7 0 1.2.5 1.4 1.2 1.2-1.6 3.4-2.6 6.6-2.2-.9.9-1.3 2-1.2 3.3.6.1 1.2.4 1.7.9-1.2.1-2.2.6-2.8 1.6-.9-.7-2.1-.7-3.2.3-.7.7-1.1 1.9-1.4 3.4L12 18.2l-1.1-2.2c-.3-1.5-.7-2.7-1.4-3.4-1.1-1-2.3-1-3.2-.3-.6-1-1.6-1.5-2.8-1.6.5-.5 1.1-.8 1.7-.9.1-1.3-.3-2.4-1.2-3.3 3.2-.4 5.4.6 6.6 2.2.2-.7.7-1.2 1.4-1.2z"
      />
    </svg>
  );
}

export function Skull({ size = 24 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M12 2C7.6 2 4 5.4 4 9.6c0 2.6 1.3 4.8 3.3 6.1V19c0 .6.4 1 1 1H10v-2h1v2h2v-2h1v2h1.7c.6 0 1-.4 1-1v-3.3c2-1.3 3.3-3.5 3.3-6.1C20 5.4 16.4 2 12 2zM8.5 12.5a2 2 0 100-4 2 2 0 000 4zm7 0a2 2 0 100-4 2 2 0 000 4z"
      />
    </svg>
  );
}

/** Halo over a small spark: the Wish card. */
export function Halo({ size = 40 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <ellipse cx="24" cy="10" rx="14" ry="5" fill="none" stroke="currentColor" strokeWidth="3" />
      <path fill="currentColor" d="M24 18l3.2 7.4 8 .7-6 5.3 1.8 7.8L24 35l-7 4.2 1.8-7.8-6-5.3 8-.7z" />
    </svg>
  );
}

/** Two horns over a small flame: the Dread card. */
export function Horns({ size = 40 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M8 4c-.5 9 3 14 9 16l-3 5C7 23 4 14 8 4zM40 4c.5 9-3 14-9 16l3 5c7-2 10-11 6-21z" />
      <path fill="currentColor" d="M24 20c4 5 7 8 7 12a7 7 0 11-14 0c0-4 3-7 7-12z" />
    </svg>
  );
}


const INK = "#1a0d0d";
const f1 = (n: number) => n.toFixed(1);

/** Half width of a finger at t (0 = base, 1 = end of the flesh): a little bony at the knuckles. */
function halfWidth(t: number, base: number): number {
  const bump = (c: number, s: number, a: number) => a * base * Math.exp(-(((t - c) / s) ** 2));
  return Math.max(0.8, base * (1 - 0.22 * t) + bump(0.3, 0.07, 0.1) + bump(0.62, 0.07, 0.07) - bump(0.46, 0.06, 0.07));
}

interface Limb {
  x: number;
  y: number;
  len: number;
  base: number;
  /** Degrees clockwise from "up". 90 points right. */
  angle: number;
}

/** A finger already placed on the page, so one skin gradient and one outline cover the whole hand. */
function limbPath({ x, y, len, base, angle }: Limb): string {
  const a = (angle * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const place = (px: number, py: number) => `${f1(px * cos - py * sin + x)} ${f1(px * sin + py * cos + y)}`;
  const steps = 22;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const py = -len * 0.92 * t;
    const h = halfWidth(t, base);
    left.push(place(-h, py));
    right.push(place(h, py));
  }
  return `M ${left.join(" L ")} L ${right.reverse().join(" L ")} Z`;
}

/** A short, pointed nail at the end of a finger. */
function nailPath({ x, y, len, base, angle }: Limb): string {
  const a = (angle * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const place = (px: number, py: number) => `${f1(px * cos - py * sin + x)} ${f1(px * sin + py * cos + y)}`;
  const w = halfWidth(0.9, base) * 0.9;
  return `M ${place(-w, -len * 0.8)} Q ${place(-w * 1.1, -len * 0.95)} ${place(0, -len * 1.12)} Q ${place(w * 1.1, -len * 0.95)} ${place(w, -len * 0.8)} Z`;
}

/** The palm and fingers of the left hand, palm up, fingers reaching toward the middle. */
const FINGERS: Limb[] = [
  { x: 172, y: 336, len: 86, base: 12, angle: 50 },
  { x: 180, y: 358, len: 98, base: 12.5, angle: 76 },
  { x: 180, y: 382, len: 92, base: 12, angle: 102 },
  { x: 170, y: 404, len: 74, base: 10.5, angle: 128 },
];
const THUMB: Limb = { x: 128, y: 330, len: 74, base: 15, angle: 28 };
const PALM = "M64 334 C84 306 150 302 188 326 C208 342 210 398 190 418 C152 446 90 442 62 416 Z";
const SLEEVE = "M-20 318 L66 336 L62 418 L-20 440 Z";

interface HandProps {
  side: "wish" | "dread";
}

/** One open hand. Drawn twice, fat and dark then thin with skin on top, so only the outer outline shows. */
function Hand({ side }: HandProps) {
  const skin = `url(#host-skin-${side})`;
  const shapes = (mode: "outline" | "skin") => {
    const props = mode === "outline" ? { fill: INK, stroke: INK, strokeWidth: 4.5, strokeLinejoin: "round" as const } : { fill: skin, stroke: "none" };
    return (
      <g>
        <path d={limbPath(THUMB)} {...props} />
        {FINGERS.map((f) => (
          <path key={f.angle} d={limbPath(f)} {...props} />
        ))}
        <path d={PALM} {...props} />
      </g>
    );
  };
  return (
    <g className={`mood-host-hand mood-host-hand-${side}`}>
      <path d={SLEEVE} fill="#17110f" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M52 334 L56 420" stroke="#5a2a2a" strokeWidth="3" strokeLinecap="round" />
      {shapes("outline")}
      {shapes("skin")}
      {/* ink hatching gives the flat colour the look of a comic panel */}
      <g fill="url(#host-hatch)">
        {FINGERS.map((f) => (
          <path key={`h${f.angle}`} d={limbPath(f)} />
        ))}
        <path d={limbPath(THUMB)} />
        <path d={PALM} />
      </g>
      {/* creases across the palm */}
      <path d="M92 352 C112 366 140 368 170 360 M96 384 C118 394 144 394 168 386" fill="none" stroke={INK} strokeOpacity="0.4" strokeWidth="2.2" strokeLinecap="round" />
      {FINGERS.map((f) => (
        <path key={`n${f.angle}`} d={nailPath(f)} fill="#1a0507" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
      ))}
      <path d={nailPath(THUMB)} fill="#1a0507" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
    </g>
  );
}

/**
 * The Postmaster: a pale host in a wide hat and a high collar who holds out two open palms, one lit
 * by candlelight (Wish) and one by blood red (Dread), with a wax seal that says OR. It is an original
 * figure that borrows only the old "this or that" composition. The two letters sit above the palms
 * as real buttons, so this art is decorative and hidden from assistive tech.
 */
export function MoodHost() {
  return (
    <svg className="mood-host-art" viewBox="0 0 600 480" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="host-skin-wish" gradientUnits="userSpaceOnUse" x1="50" y1="300" x2="290" y2="470">
          <stop offset="0" stopColor="#fbefcd" />
          <stop offset="0.6" stopColor="#e2c285" />
          <stop offset="1" stopColor="#b08a4c" />
        </linearGradient>
        <linearGradient id="host-skin-dread" gradientUnits="userSpaceOnUse" x1="50" y1="300" x2="290" y2="470">
          <stop offset="0" stopColor="#f6c4ba" />
          <stop offset="0.6" stopColor="#d4685e" />
          <stop offset="1" stopColor="#9a3030" />
        </linearGradient>
        <linearGradient id="host-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e4ddd0" />
          <stop offset="1" stopColor="#a39b8e" />
        </linearGradient>
        <linearGradient id="host-coat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2220" />
          <stop offset="1" stopColor="#0d0808" />
        </linearGradient>
        <radialGradient id="host-seal" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#d23a3a" />
          <stop offset="0.6" stopColor="#8e1212" />
          <stop offset="1" stopColor="#450606" />
        </radialGradient>
        <linearGradient id="host-brimshade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.75" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <pattern id="host-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="#000" strokeOpacity="0.2" strokeWidth="1.6" />
        </pattern>
      </defs>

      {/* coat, with a jagged fur collar */}
      <path d="M150 480 L176 292 Q236 232 300 238 Q364 232 424 292 L450 480 Z" fill="url(#host-coat)" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M150 480 L176 292 Q236 232 300 238 Q364 232 424 292 L450 480 Z" fill="url(#host-hatch)" />
      <path d="M300 372 L300 480 M270 330 L286 480 M330 330 L314 480" stroke="#000" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M182 296 L196 262 L208 284 L222 246 L236 272 L252 232 L266 262 L284 236 L296 272 L296 330 L182 330 Z"
        fill="#58504a"
        stroke={INK}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M418 296 L404 262 L392 284 L378 246 L364 272 L348 232 L334 262 L316 236 L304 272 L304 330 L418 330 Z"
        fill="#58504a"
        stroke={INK}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* neck and face */}
      <path d="M268 214 L268 250 Q300 268 332 250 L332 214 Z" fill="#8f877b" stroke={INK} strokeWidth="2.4" />
      <path d="M252 86 Q242 150 266 200 Q300 232 334 200 Q358 150 348 86 Z" fill="url(#host-face)" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M252 86 Q242 150 266 200 Q300 232 334 200 Q358 150 348 86 Z" fill="url(#host-hatch)" />
      <path d="M254 86 H346 V122 H254 Z" fill="url(#host-brimshade)" />
      <path d="M268 114 L290 116 M332 114 L310 116" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="278" cy="142" rx="14" ry="9" fill="#000" fillOpacity="0.28" />
      <ellipse cx="322" cy="142" rx="14" ry="9" fill="#000" fillOpacity="0.28" />
      <ellipse cx="278" cy="136" rx="10" ry="17" fill="#0a0506" transform="rotate(-6 278 136)" />
      <ellipse cx="322" cy="136" rx="10" ry="17" fill="#0a0506" transform="rotate(6 322 136)" />
      {/* the glints in the eye sockets follow the letter you point at */}
      <g className="mood-host-eyes">
        <circle cx="278" cy="136" r="3" fill="#fff" />
        <circle cx="322" cy="136" r="3" fill="#fff" />
      </g>
      <path d="M300 144 L295 176 L305 177" fill="none" stroke={INK} strokeOpacity="0.7" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M280 196 Q300 190 320 196" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />

      {/* wide-brimmed hat */}
      <path d="M238 86 L246 26 Q300 8 354 26 L362 86 Z" fill="#0d0a0b" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <rect x="240" y="66" width="120" height="12" fill="#6a1016" />
      <ellipse cx="300" cy="88" rx="128" ry="17" fill="#0d0a0b" stroke={INK} strokeWidth="3" />
      <path d="M190 90 Q300 112 410 90" fill="none" stroke="#fff" strokeOpacity="0.1" strokeWidth="2" />

      <Hand side="wish" />
      <g transform="translate(600 0) scale(-1 1)">
        <Hand side="dread" />
      </g>

      {/* the wax seal that says OR */}
      <circle cx="300" cy="346" r="31" fill="url(#host-seal)" stroke="#2a0505" strokeWidth="3" />
      <circle cx="300" cy="346" r="23" fill="none" stroke="#2a0505" strokeOpacity="0.55" strokeWidth="2" />
      <text x="300" y="355" textAnchor="middle" fontFamily="IM Fell English, Georgia, serif" fontWeight="700" fontSize="25" fill="#f6dcc0">
        OR
      </text>
    </svg>
  );
}
