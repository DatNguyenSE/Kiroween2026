/**
 * Spirit board geometry (pure). Every position is in board units: the board is 1000 units wide and
 * `h` units tall, and the component scales it to pixels. Two layouts:
 *
 *   wide  10:7, two arcs of 13 letters (A to M, N to Z), for containers at least 640 px wide
 *   tall  10:14.5, four arcs of 7, 7, 6 and 6 letters, so each target stays at least 44 px apart at 360 px
 */
export interface Glyph {
  ch: string;
  x: number;
  y: number;
  /** Rotation in degrees, following the arc. */
  rot: number;
}

export interface Spot {
  x: number;
  y: number;
}

export interface BoardLayout {
  name: "wide" | "tall";
  w: 1000;
  h: number;
  letters: Glyph[];
  digits: Glyph[];
  letterSize: number;
  digitSize: number;
  wordSize: number;
  yes: Spot;
  no: Spot;
  sun: Spot & { r: number };
  moon: Spot & { r: number };
  goodbye: Spot;
  /** The clue band at the top: its top edge and height. */
  clue: { top: number; height: number };
  /** Where the planchette rests before the first move. */
  start: Spot;
  /** A letter is under the lens when the lens center is this close to it. */
  selectR: number;
  /** Planchette width; its lens radius is 0.2 of that. */
  planchetteW: number;
  /** The candles stand at the bottom corners: centers of their bases and their height. */
  candles: { left: Spot; right: Spot; height: number };
}

/** Letters along a dome: a circle centered below the row, so the ends sit lower than the middle. */
function arc(chars: string, top: number, radius: number, halfSpan: number): Glyph[] {
  const n = chars.length;
  const cy = top + radius;
  return [...chars].map((ch, i) => {
    const dx = n === 1 ? 0 : -halfSpan + (i * 2 * halfSpan) / (n - 1);
    const theta = Math.asin(dx / radius);
    return { ch, x: 500 + dx, y: cy - radius * Math.cos(theta), rot: (theta * 180) / Math.PI };
  });
}

function row(chars: string, y: number, x0: number, x1: number): Glyph[] {
  const n = chars.length;
  return [...chars].map((ch, i) => ({ ch, x: x0 + (i * (x1 - x0)) / (n - 1), y, rot: 0 }));
}

export const WIDE: BoardLayout = {
  name: "wide",
  w: 1000,
  h: 700,
  letters: [...arc("ABCDEFGHIJKLM", 290, 1500, 405), ...arc("NOPQRSTUVWXYZ", 422, 1400, 372)],
  digits: row("1234567890", 552, 300, 700),
  letterSize: 53,
  digitSize: 30,
  wordSize: 44,
  yes: { x: 120, y: 212 },
  no: { x: 880, y: 212 },
  sun: { x: 120, y: 112, r: 48 },
  moon: { x: 880, y: 112, r: 46 },
  goodbye: { x: 500, y: 636 },
  clue: { top: 46, height: 150 },
  start: { x: 500, y: 482 },
  selectR: 36,
  planchetteW: 150,
  candles: { left: { x: 72, y: 684 }, right: { x: 928, y: 684 }, height: 170 },
};

export const TALL: BoardLayout = {
  name: "tall",
  w: 1000,
  h: 1470,
  letters: [...arc("ABCDEFG", 575, 1700, 366), ...arc("HIJKLMN", 750, 1700, 366), ...arc("OPQRST", 925, 1700, 310), ...arc("UVWXYZ", 1100, 1700, 310)],
  digits: row("1234567890", 1252, 180, 820),
  letterSize: 98,
  digitSize: 46,
  wordSize: 62,
  yes: { x: 138, y: 462 },
  no: { x: 862, y: 462 },
  sun: { x: 138, y: 365, r: 58 },
  moon: { x: 862, y: 365, r: 56 },
  goodbye: { x: 500, y: 1374 },
  clue: { top: 40, height: 270 },
  start: { x: 500, y: 838 },
  selectR: 62,
  planchetteW: 250,
  candles: { left: { x: 92, y: 1458 }, right: { x: 908, y: 1458 }, height: 190 },
};

/** Wide only when the container is wide enough and not much taller than it is wide. */
export function pickLayout(width: number, height: number): BoardLayout {
  return width >= 640 && (height <= 0 || width / height >= 0.95) ? WIDE : TALL;
}

/** The letter whose center is nearest to the point and within the layout's select radius, or null. */
export function letterAt(layout: BoardLayout, x: number, y: number): Glyph | null {
  let best: Glyph | null = null;
  let bestD = layout.selectR;
  for (const g of layout.letters) {
    const d = Math.hypot(g.x - x, g.y - y);
    if (d <= bestD) {
      best = g;
      bestD = d;
    }
  }
  return best;
}

export function glyphOf(layout: BoardLayout, ch: string): Glyph | undefined {
  return layout.letters.find((g) => g.ch === ch);
}

/** Wrong letters near a point, nearest first: the board drifts toward one of these. */
export function wrongNear(layout: BoardLayout, x: number, y: number, right: string, count = 5): Glyph[] {
  return layout.letters
    .filter((g) => g.ch !== right)
    .map((g) => ({ g, d: Math.hypot(g.x - x, g.y - y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((e) => e.g);
}
