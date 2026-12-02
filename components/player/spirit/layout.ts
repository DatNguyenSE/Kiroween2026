/**
 * Spirit board geometry (pure). Every position is in board units: the board is 1000 units wide and
 * `h` units tall, and the component scales it to pixels. Two layouts:
 *
 *   wide  10:7, two arcs of 13 letters (A to M, N to Z), for containers at least 640 px wide
 *   tall  10:12, four arcs of 7, 7, 6 and 6 letters, so each target stays at least 44 px apart at 360 px
 *   lid   1000 x 1000..1500 (follows the panel), four arcs plus a groove for the spelled letters (lidLayout)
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
  name: "wide" | "tall" | "lid";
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
  /** Letter button size in board units (each button is at least 44 px). */
  hit: { w: number; h: number };
  /** The lid only: the carved groove that holds the spelled letters, centered at `y`. */
  slot?: { y: number; height: number; width: number };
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
  // On the table beside the board, clear of the letter arcs (the board leaves room for them).
  candles: { left: { x: -66, y: 690 }, right: { x: 1066, y: 690 }, height: 200 },
  hit: { w: 64, h: 78 },
};

/** Board units the candles stand outside the board on each side (the wide layout only). */
export function candleOverhang(layout: BoardLayout): number {
  const half = layout.candles.height * 0.43 * 0.5;
  return Math.max(0, -(layout.candles.left.x - half));
}

export const TALL: BoardLayout = {
  name: "tall",
  w: 1000,
  h: 1200,
  letters: [...arc("ABCDEFG", 420, 1700, 366), ...arc("HIJKLMN", 568, 1700, 366), ...arc("OPQRST", 716, 1700, 310), ...arc("UVWXYZ", 864, 1700, 310)],
  digits: row("1234567890", 1010, 200, 800),
  letterSize: 96,
  digitSize: 44,
  wordSize: 58,
  yes: { x: 250, y: 318 },
  no: { x: 750, y: 318 },
  sun: { x: 110, y: 318, r: 50 },
  moon: { x: 890, y: 318, r: 48 },
  goodbye: { x: 500, y: 1104 },
  clue: { top: 34, height: 236 },
  start: { x: 500, y: 650 },
  selectR: 62,
  planchetteW: 240,
  // In the bottom corners, below and outside the letter arcs and beside the numbers.
  candles: { left: { x: 84, y: 1186 }, right: { x: 916, y: 1186 }, height: 150 },
  hit: { w: 124, h: 150 },
};

const LID_MIN_H = 1000;
const LID_MAX_H = 1500;

/**
 * The board carved into a gift box lid seen from above. It fills its panel: the height follows the panel
 * aspect (square = 1000, 3:4 = 1333), clamped to 1000..1500, and the four letter arcs spread to fill it.
 * Each arc of 7 letters is 122 units apart, so at 360 px wide every letter stays 44 px from the next.
 * The spelled letters sit in a groove at the bottom, carved into the same wood.
 */
export function lidLayout(panelW: number, panelH: number): BoardLayout {
  const raw = panelW > 0 && panelH > 0 ? (panelH / panelW) * 1000 : 1250;
  // Rounded so small resizes keep the same layout object (and the planchette where it is).
  const h = Math.round(Math.min(LID_MAX_H, Math.max(LID_MIN_H, raw)) / 10) * 10;
  return lidCache.get(h) ?? buildLid(h);
}

const lidCache = new Map<number, BoardLayout>();

function buildLid(h: number): BoardLayout {
  const extra = h - LID_MIN_H;
  const clueTop = 34 + extra * 0.04;
  const clueH = 150 + extra * 0.18;
  const rowY = clueTop + clueH + 46 + extra * 0.03;
  const slotH = 116;
  const slotY = h - 44 - slotH / 2 - extra * 0.02;
  const goodbyeY = slotY - slotH / 2 - 44;
  // No numeral row on the lid: at lid sizes it was too small to read, and the letters get the room.
  const firstTop = rowY + 90;
  const lastTop = goodbyeY - 104;
  const gap = Math.min(190, (lastTop - firstTop) / 3);
  const tops = [0, 1, 2, 3].map((i) => firstTop + i * gap);
  const layout: BoardLayout = {
    name: "lid",
    w: 1000,
    h,
    letters: [...arc("ABCDEFG", tops[0], 1700, 366), ...arc("HIJKLMN", tops[1], 1700, 366), ...arc("OPQRST", tops[2], 1700, 310), ...arc("UVWXYZ", tops[3], 1700, 310)],
    digits: [],
    letterSize: Math.min(104, 84 + extra * 0.06),
    digitSize: 40,
    wordSize: 54,
    yes: { x: 262, y: rowY },
    no: { x: 738, y: rowY },
    sun: { x: 110, y: rowY, r: 46 },
    moon: { x: 890, y: rowY, r: 44 },
    goodbye: { x: 500, y: goodbyeY },
    clue: { top: clueTop, height: clueH },
    // The planchette waits over GOODBYE, as on a board put away after the last session.
    start: { x: 500, y: goodbyeY },
    selectR: 58,
    planchetteW: 214,
    // Not drawn on the lid; kept so the shared candle-lean math has numbers.
    candles: { left: { x: 0, y: h }, right: { x: 1000, y: h }, height: 0 },
    hit: { w: 120, h: Math.min(150, gap) },
    slot: { y: slotY, height: slotH, width: 760 },
  };
  lidCache.set(h, layout);
  return layout;
}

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
