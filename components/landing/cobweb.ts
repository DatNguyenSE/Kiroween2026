/**
 * A corner cobweb as SVG path data, built from a seed so server and client render the same strands.
 * The anchor is the top-left corner (0, 0); rotate the SVG for other corners. Pure, no DOM.
 */
export interface Cobweb {
  /** Radial strands from the anchor, drawn first. */
  spokes: string[];
  /** Sagging rings, innermost first; each ring is one path per gap between spokes. */
  rings: string[][];
}

/** Small deterministic PRNG (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function cornerWeb(size: number, seed = 7, spokeCount = 7, ringCount = 6): Cobweb {
  const rand = rng(seed);
  // Angles from along the top edge (0) to down the left edge (90 degrees), slightly jittered.
  const angles = Array.from({ length: spokeCount }, (_, i) => {
    const base = (i / (spokeCount - 1)) * (Math.PI / 2);
    const jitter = i === 0 || i === spokeCount - 1 ? 0 : (rand() - 0.5) * 0.12;
    return base + jitter;
  });
  const lengths = angles.map(() => size * (0.86 + rand() * 0.14));
  const at = (i: number, r: number) => [Math.cos(angles[i]) * r, Math.sin(angles[i]) * r] as const;

  const spokes = angles.map((_, i) => {
    const [x, y] = at(i, lengths[i]);
    return `M0 0L${r1(x)} ${r1(y)}`;
  });

  const rings: string[][] = [];
  for (let j = 1; j <= ringCount; j++) {
    const radius = size * Math.pow(j / (ringCount + 0.5), 1.15);
    const segs: string[] = [];
    for (let i = 0; i < spokeCount - 1; i++) {
      const ra = Math.min(radius * (0.97 + rand() * 0.06), lengths[i]);
      const rb = Math.min(radius * (0.97 + rand() * 0.06), lengths[i + 1]);
      const [ax, ay] = at(i, ra);
      const [bx, by] = at(i + 1, rb);
      // The thread sags toward the anchor between two spokes.
      const mid = (angles[i] + angles[i + 1]) / 2;
      const sag = ((ra + rb) / 2) * (0.8 + rand() * 0.06);
      const cx = Math.cos(mid) * sag;
      const cy = Math.sin(mid) * sag;
      segs.push(`M${r1(ax)} ${r1(ay)}Q${r1(cx)} ${r1(cy)} ${r1(bx)} ${r1(by)}`);
    }
    rings.push(segs);
  }
  return { spokes, rings };
}

/** An old web sagging into a bottom corner: torn rings, broken threads hanging down, dew on the silk. */
export interface TornWeb {
  spokes: string[];
  /** Surviving ring segments, innermost first. */
  rings: string[][];
  /** Broken threads that hang down under their own weight. */
  threads: string[];
  /** Dew drops: on the rings and at the end of each hanging thread. */
  drops: { cx: number; cy: number; r: number }[];
}

/**
 * The anchor is the bottom-left corner (0, size) and gravity points down the SVG, so the hanging
 * threads need no rotation. Built from a seed, like `cornerWeb`.
 */
export function tornWeb(size: number, seed = 3, spokeCount = 6, ringCount = 5): TornWeb {
  const rand = rng(seed);
  // From straight up the left edge (-90 degrees) to along the bottom edge (0).
  const angles = Array.from({ length: spokeCount }, (_, i) => {
    const base = -Math.PI / 2 + (i / (spokeCount - 1)) * (Math.PI / 2);
    const jitter = i === 0 || i === spokeCount - 1 ? 0 : (rand() - 0.5) * 0.14;
    return base + jitter;
  });
  // One spoke snapped short, the rest nearly full length.
  const snapped = 1 + Math.floor(rand() * (spokeCount - 2));
  const lengths = angles.map((_, i) => size * (i === snapped ? 0.55 : 0.84 + rand() * 0.16));
  const at = (i: number, r: number) => [Math.cos(angles[i]) * r, size + Math.sin(angles[i]) * r] as const;

  const spokes = angles.map((_, i) => {
    const [x, y] = at(i, lengths[i]);
    return `M0 ${size}L${r1(x)} ${r1(y)}`;
  });

  const rings: string[][] = [];
  const threads: string[] = [];
  const drops: TornWeb["drops"] = [];
  for (let j = 1; j <= ringCount; j++) {
    const radius = size * Math.pow(j / (ringCount + 0.4), 1.1);
    const segs: string[] = [];
    for (let i = 0; i < spokeCount - 1; i++) {
      const [ax, ay] = at(i, Math.min(radius * (0.96 + rand() * 0.08), lengths[i]));
      const [bx, by] = at(i + 1, Math.min(radius * (0.96 + rand() * 0.08), lengths[i + 1]));
      const torn = j > 1 && (rand() < 0.16 + j * 0.05 || radius > lengths[i] || radius > lengths[i + 1]);
      if (torn) {
        // The broken end falls: a slack thread with a drop at its tip.
        if (rand() < 0.55) {
          const fall = size * (0.1 + rand() * 0.22);
          const ex = ax + (rand() - 0.5) * 10;
          const ey = Math.min(size + 6, ay + fall);
          threads.push(`M${r1(ax)} ${r1(ay)}Q${r1(ax + 6)} ${r1((ay + ey) / 2)} ${r1(ex)} ${r1(ey)}`);
          drops.push({ cx: r1(ex), cy: r1(ey + 2), r: r1(2 + rand() * 1.6) });
        }
        continue;
      }
      const mid = (angles[i] + angles[i + 1]) / 2;
      const sag = ((Math.hypot(ax, ay - size) + Math.hypot(bx, by - size)) / 2) * (0.8 + rand() * 0.06);
      const cx = Math.cos(mid) * sag;
      const cy = size + Math.sin(mid) * sag;
      segs.push(`M${r1(ax)} ${r1(ay)}Q${r1(cx)} ${r1(cy)} ${r1(bx)} ${r1(by)}`);
      // Dew collects at the lowest point of some threads (the quadratic's midpoint).
      if (rand() < 0.3) drops.push({ cx: r1((ax + 2 * cx + bx) / 4), cy: r1((ay + 2 * cy + by) / 4), r: r1(1.4 + rand() * 1.2) });
    }
    rings.push(segs);
  }
  return { spokes, rings, threads, drops };
}
