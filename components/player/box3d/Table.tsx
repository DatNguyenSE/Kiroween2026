"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./box3d.css";

/**
 * The dark candlelit wooden table shared by the box and the spirit board (rituals contract, "Wooden box and the
 * lying demon"). The plank photo (public/photo/spirit/table.webp), two tallow candles (public/photo/spirit/
 * candle.webp) with flames drawn in CSS, warm pools of candlelight, a cold tint and a vignette.
 *
 *   <Table light={0..1}>{children}</Table>
 *
 * `light` (BOX.startLight 0.55, up to 1 when a Wish box opens, down to 0.03 in the Dread flow) sets the
 * exposure of the room: brighter wood and flames at 1; at low light the candles burn lower, the room goes cold
 * and blue and the vignette closes in. Children render on top, filling the table. Decorative only (aria-hidden
 * on every layer it draws). Flames flicker slowly (all motion under 3 changes per second); reduced motion
 * stops the flicker.
 */
export interface CandleSpot {
  /** Center of the candle base, as fractions of the table width and height. */
  x: number;
  y: number;
  /** Candle height as a fraction of the table height. */
  h: number;
}

/** Where the two candles stand for a table of this size. WoodBox uses the same spots for its 3D lights. */
export function candleSpots(width: number, height: number): [CandleSpot, CandleSpot] {
  if (height > width * 1.05) {
    // Portrait: behind the box, in the top corners.
    return [
      { x: 0.13, y: 0.27, h: 0.15 },
      { x: 0.87, y: 0.24, h: 0.13 },
    ];
  }
  // Landscape: either side of the box, a little behind it.
  return [
    { x: 0.19, y: 0.5, h: 0.27 },
    { x: 0.81, y: 0.46, h: 0.24 },
  ];
}

export function Table({ light, children, reduced = false }: { light: number; children?: ReactNode; reduced?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1280, h: 800 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setSize({ w: el.clientWidth || 1, h: el.clientHeight || 1 });
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const spots = candleSpots(size.w, size.h);
  const l = Math.max(0, Math.min(1, light));
  return (
    <div ref={ref} className={`w3t${reduced ? " is-reduced" : ""}`} style={{ "--light": l } as CSSProperties} data-testid="table">
      <div className="w3t-photo" aria-hidden="true" />
      <div
        className="w3t-pool"
        aria-hidden="true"
        style={
          {
            "--lx": `${spots[0].x * 100}%`,
            "--ly": `${(spots[0].y - spots[0].h * 0.5) * 100}%`,
            "--rx": `${spots[1].x * 100}%`,
            "--ry": `${(spots[1].y - spots[1].h * 0.5) * 100}%`,
          } as CSSProperties
        }
      />
      {spots.map((s, i) => {
        const h = s.h * size.h;
        const w = h * 0.43;
        return (
          <div key={i} className={`w3t-candle w3t-candle-${i ? "r" : "l"}`} aria-hidden="true" style={{ left: s.x * size.w - w / 2, top: s.y * size.h - h, width: w, height: h }}>
            <span className="w3t-candle-shadow" />
            <span className="w3t-candle-glow" />
            {/* eslint-disable-next-line @next/next/no-img-element -- a small decorative photo, sized by the table */}
            <img className="w3t-wax" src="/photo/spirit/candle.webp" alt="" draggable={false} />
            <span className="w3t-wick" />
            <span className="w3t-flame-wrap">
              <span className="w3t-flame" />
            </span>
          </div>
        );
      })}
      <div className="w3t-cold" aria-hidden="true" />
      <div className="w3t-vignette" aria-hidden="true" />
      <div className="w3t-content">{children}</div>
      <div className="w3t-grain" aria-hidden="true" />
    </div>
  );
}

export default Table;
