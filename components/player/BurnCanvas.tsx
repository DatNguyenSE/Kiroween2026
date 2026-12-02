"use client";

import { useEffect, useRef } from "react";

/**
 * The Burn_Transform (Requirement 36.4): the paper catches in a few places and the burn spreads in
 * irregular patches. Each cell of a small grid gets a burn time from fractal noise plus its distance to
 * the nearest ignition point. As the front passes a cell it scorches brown, glows as an ember, then
 * turns to char. The grid is drawn small and scaled up, which softens the edges like real paper.
 * A second canvas holds only the embers and is blurred in CSS for the glow.
 */
const W = 180;
const H = 320;
const SCORCH = 0.07;
const EMBER = 0.06;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise, four octaves. */
function noiseField(seed: number): (x: number, y: number) => number {
  const rand = rng(seed);
  const G = 64;
  const grid = Array.from({ length: G * G }, rand);
  const at = (i: number, j: number) => grid[((j % G) + G) % G * G + (((i % G) + G) % G)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const value = (x: number, y: number) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = smooth(x - i);
    const fy = smooth(y - j);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return a + (b - a) * fy;
  };
  return (x, y) => {
    let sum = 0;
    let amp = 0.5;
    let f = 1;
    for (let o = 0; o < 4; o++) {
      sum += amp * value(x * f, y * f);
      amp *= 0.5;
      f *= 2.03;
    }
    return sum / 0.9375;
  };
}

/** Burn time of every cell, 0 (first) to 1 (last). */
function burnTimes(seed: number): Float32Array {
  const n = noiseField(seed);
  const sparks = [
    [0.18, 0.86],
    [0.84, 0.62],
    [0.42, 0.18],
  ];
  const out = new Float32Array(W * H);
  let min = Infinity;
  let max = -Infinity;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      let d = Infinity;
      for (const [sx, sy] of sparks) d = Math.min(d, Math.hypot((u - sx) * 0.9, (v - sy) * 1.6));
      const t = 0.58 * n(u * 5.5, v * 9.5) + 0.42 * d;
      out[y * W + x] = t;
      if (t < min) min = t;
      if (t > max) max = t;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - min) / (max - min);
  return out;
}

interface Props {
  /** How long the burn takes to cover the whole letter. */
  durationMs: number;
  /** Reduced motion: no spreading front, the char fades in instead (36.6). */
  still?: boolean;
  seed?: number;
}

export function BurnCanvas({ durationMs, still = false, seed = 7 }: Props) {
  const charRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = charRef.current?.getContext("2d");
    const g = glowRef.current?.getContext("2d");
    if (!c || !g) return;
    const times = burnTimes(seed);
    const grain = rng(seed + 1);
    const tex = Float32Array.from({ length: W * H }, () => grain());
    const charImg = c.createImageData(W, H);
    const glowImg = g.createImageData(W, H);
    const draw = (p: number) => {
      const front = p * (1 + SCORCH + EMBER) - EMBER;
      const cd = charImg.data;
      const gd = glowImg.data;
      for (let i = 0; i < times.length; i++) {
        const d = front - times[i];
        const k = i * 4;
        gd[k + 3] = 0;
        if (d > EMBER) {
          const v = 6 + tex[i] * 10;
          cd[k] = v + 4;
          cd[k + 1] = v;
          cd[k + 2] = v - 2;
          cd[k + 3] = 255;
        } else if (d > 0) {
          // Ember: bright at the front, deep red where it is about to go out.
          const e = d / EMBER;
          cd[k] = 255 - 105 * e;
          cd[k + 1] = 196 - 166 * e;
          cd[k + 2] = 96 - 86 * e;
          cd[k + 3] = 255;
          gd[k] = 255;
          gd[k + 1] = 140 - 60 * e;
          gd[k + 2] = 40;
          gd[k + 3] = 255 * (1 - e * 0.7);
        } else if (d > -SCORCH) {
          // Scorch: the paper browns just ahead of the flame.
          const s = 1 + d / SCORCH;
          cd[k] = 92 - 40 * s;
          cd[k + 1] = 56 - 30 * s;
          cd[k + 2] = 24 - 10 * s;
          cd[k + 3] = 230 * s * s;
        } else {
          cd[k + 3] = 0;
        }
      }
      c.putImageData(charImg, 0, 0);
      g.putImageData(glowImg, 0, 0);
    };
    if (still) {
      draw(1.2);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1.15, (now - start) / durationMs);
      draw(p);
      if (p < 1.15) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [durationMs, still, seed]);
  return (
    <div className={`burn${still ? " burn-still" : ""}`} aria-hidden="true">
      <canvas ref={charRef} width={W} height={H} className="burn-char" />
      <canvas ref={glowRef} width={W} height={H} className="burn-glow" />
    </div>
  );
}
