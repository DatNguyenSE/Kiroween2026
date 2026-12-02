"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import type { HandClock } from "./HandCanvas";
import { HAND_MS, jitter, normalizedMs, smooth } from "./timeline";

/**
 * 2D fallback when WebGL is missing or fails: a drawn severed hand that follows the same timeline
 * (emerge, crawl, freeze, leap, impact) with CSS transforms. Same callbacks, driven by HandScare.
 */
export function HandFallback2D({ clock, speed, reduced }: { clock: MutableRefObject<HandClock>; speed: number; reduced: boolean }) {
  const hand = useRef<SVGGElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const fingers = useRef<(SVGGElement | null)[]>([]);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const h = hand.current;
      if (!h) return;
      const start = clock.current.start;
      const T = reduced ? HAND_MS.leapEnd + 200 : start == null ? 0 : normalizedMs(performance.now() - start, speed);
      const s = T / 1000;
      let x = 0;
      let y = 0;
      let sc = 0.25;
      let rot = 180;
      let blur = 0;
      let squash = 1;
      let curl = 0;
      if (T < HAND_MS.emergeEnd) {
        const f = smooth((T - (HAND_MS.emergeEnd - 250)) / 230);
        y = -18 + f * 8;
        sc = 0.24;
        rot = 180 - f * 180 + jitter(s * 20, 1) * 6;
        curl = 0.5 + jitter(s * 16, 2) * 0.5;
      } else if (T < HAND_MS.crawlEnd) {
        const u = (T - HAND_MS.emergeEnd) / (HAND_MS.crawlEnd - HAND_MS.emergeEnd);
        y = -10 + u * 22;
        x = Math.sin(u * Math.PI * 2.6) * 14;
        sc = 0.25 + u * 0.3;
        rot = Math.cos(u * Math.PI * 2.6) * 18;
        curl = 0.5 + Math.sin(s * Math.PI * 15) * 0.4;
      } else if (T < HAND_MS.freezeEnd) {
        y = 12;
        x = Math.sin(Math.PI * 2.6) * 14;
        sc = 0.58;
        rot = 0;
        curl = 0.9;
      } else if (T < HAND_MS.leapEnd) {
        const l = (T - HAND_MS.freezeEnd) / (HAND_MS.leapEnd - HAND_MS.freezeEnd);
        y = 12 * (1 - l);
        x = Math.sin(Math.PI * 2.6) * 14 * (1 - l);
        sc = 0.58 + l * l * 2.2;
        rot = 0;
        blur = Math.sin(l * Math.PI) * 8;
        curl = 0.9 * (1 - l);
      } else {
        sc = 2.7;
        squash = 0.92;
        curl = 0;
      }
      h.style.transform = `translate(${x}vw, ${y}vh) scale(${sc}, ${sc * squash}) rotate(${rot}deg)`;
      fingers.current.forEach((g, i) => {
        if (g) g.style.transform = `scaleY(${1 - curl * 0.35 + jitter(s * 30, i) * 0.05})`;
      });
      if (wrap.current) wrap.current.style.filter = blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : "";
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [clock, speed, reduced]);

  const FINGERS = [
    { x: -62, len: 150, a: -14 },
    { x: -22, len: 176, a: -4 },
    { x: 18, len: 168, a: 4 },
    { x: 56, len: 136, a: 12 },
  ];
  return (
    <div ref={wrap} style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "radial-gradient(ellipse at 50% 30%, #2a1c14 0%, #0a0606 45%, #000 80%)" }}>
      <svg viewBox="-200 -260 400 520" style={{ width: "min(70vw, 60vh)", overflow: "visible" }} aria-hidden="true">
        <defs>
          <radialGradient id="hf-skin" cx="45%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#9aa3a9" />
            <stop offset="60%" stopColor="#5d666e" />
            <stop offset="100%" stopColor="#262b31" />
          </radialGradient>
          <linearGradient id="hf-blood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5a0303" />
            <stop offset="100%" stopColor="#1c0000" />
          </linearGradient>
        </defs>
        <g ref={hand} style={{ transformOrigin: "0 0", transformBox: "fill-box" }}>
          {FINGERS.map((f, i) => (
            <g key={i} transform={`translate(${f.x} -40) rotate(${f.a})`}>
              <g ref={(el) => { fingers.current[i] = el; }} style={{ transformOrigin: "0 0" }}>
                <path d={`M -15 0 C -18 ${-f.len * 0.5} -12 ${-f.len * 0.9} -6 ${-f.len} L 6 ${-f.len} C 12 ${-f.len * 0.9} 18 ${-f.len * 0.5} 15 0 Z`} fill="url(#hf-skin)" stroke="#12151a" strokeWidth="2" />
                <path d={`M -7 ${-f.len + 4} L -4 ${-f.len - 34} L 0 ${-f.len - 26} L 3 ${-f.len - 40} L 7 ${-f.len + 4} Z`} fill="#0a0705" />
                <path d={`M -12 ${-f.len * 0.45} q 12 -6 24 0 M -12 ${-f.len * 0.72} q 12 -5 24 0`} stroke="#2b2f36" strokeWidth="2" fill="none" />
              </g>
            </g>
          ))}
          <path d="M -88 -30 C -96 40 -70 110 -40 130 L 50 130 C 80 100 92 40 82 -36 C 40 -60 -40 -60 -88 -30 Z" fill="url(#hf-skin)" stroke="#12151a" strokeWidth="2" />
          <path d="M -86 10 C -130 -10 -150 -60 -150 -100 L -128 -108 C -120 -70 -100 -40 -70 -26 Z" fill="url(#hf-skin)" stroke="#12151a" strokeWidth="2" />
          <path d="M -30 40 q 10 30 4 70 M 10 20 q -6 40 8 90 M 40 50 q 6 30 -4 60" stroke="#2c3a4a" strokeWidth="3" fill="none" opacity="0.8" />
          <path d="M -44 128 L -40 160 L -28 150 L -18 172 L -4 156 L 8 176 L 20 154 L 34 168 L 46 148 L 50 128 Z" fill="url(#hf-blood)" />
          <path d="M -40 126 L 50 126" stroke="#140c08" strokeWidth="3" strokeDasharray="4 7" />
          <path d="M -10 172 q 2 30 -2 60 M 22 160 q 3 20 0 40" stroke="#3a0202" strokeWidth="5" strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
}
