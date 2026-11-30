"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Bat, Drop, Heart, Skull, Star } from "./mood-art";
import { SPREAD_TIMEOUT_MS, type Mood, type MoodPhase } from "./mood-machine";
import "./mood.css";

/** Where the wash starts and how far it must grow to cover the page. */
export interface MoodOrigin {
  x: number;
  y: number;
  r: number;
}

/**
 * The wash starts at the middle of the picked letter and must reach the farthest corner exactly when
 * the animation ends, so it spreads for the whole duration. Measured from the element, because a
 * keyboard click reports 0,0.
 */
export function originFrom(el: Element): MoodOrigin {
  const r = el.getBoundingClientRect();
  const x = Math.round(r.left + r.width / 2);
  const y = Math.round(r.top + r.height / 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  return { x, y, r: Math.ceil(Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y))) };
}

/** Where each themed item floats, as percentages of the page. Fixed values keep server and client markup equal. */
const ITEMS = [
  { left: 6, top: 14, size: 34, delay: 0 },
  { left: 18, top: 62, size: 26, delay: 0.3 },
  { left: 30, top: 24, size: 22, delay: 0.7 },
  { left: 44, top: 78, size: 38, delay: 0.2 },
  { left: 58, top: 12, size: 28, delay: 0.5 },
  { left: 72, top: 70, size: 32, delay: 0.9 },
  { left: 84, top: 28, size: 40, delay: 0.1 },
  { left: 92, top: 82, size: 24, delay: 0.6 },
] as const;

const SHAPES: Record<Mood, Array<(p: { size: number }) => React.ReactNode>> = {
  wish: [Star, Heart, Drop],
  dread: [Bat, Skull, Drop],
};

const noopSubscribe = () => () => {};
/** False on the server and during hydration, true afterwards, so portals never mismatch. */
const useMounted = () =>
  useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

interface Props {
  phase: MoodPhase;
  mood: Mood | null;
  origin: MoodOrigin;
  /** Hide the floating items, for example during the jumpscare so the scare stays clean. */
  hideItems?: boolean;
  onSpreadDone: () => void;
}

/**
 * The look of the picked card, drawn behind and over the page (Requirement 30). Both layers are
 * portaled to `document.body`: the wash sits behind the page content and spreads from the
 * picked card in a circle; the floating items sit above it, ignore the pointer and are hidden
 * from assistive tech.
 */
export function MoodLayers({ phase, mood, origin, hideItems = false, onSpreadDone }: Props) {
  const mounted = useMounted();

  // A stalled or hidden tab must not leave the wash waiting for an animation that never ends.
  useEffect(() => {
    if (phase !== "spreading") return;
    const t = window.setTimeout(onSpreadDone, SPREAD_TIMEOUT_MS);
    return () => window.clearTimeout(t);
  }, [phase, onSpreadDone]);

  if (!mounted || !mood) return null;
  return (
    <>
      {createPortal(
        <div
          className="mood-wash"
          data-testid="mood-wash"
          data-phase={phase}
          data-mood={mood}
          style={{ ["--ox" as string]: `${origin.x}px`, ["--oy" as string]: `${origin.y}px`, ["--r" as string]: `${origin.r}px` }}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget) onSpreadDone();
          }}
          aria-hidden="true"
        />,
        document.body,
      )}
      {createPortal(
        <div className="mood-items" data-testid="mood-items" data-mood={mood} data-on={hideItems || phase === "choose" ? "false" : "true"} aria-hidden="true">
          {ITEMS.map((it, i) => {
            const Shape = SHAPES[mood][i % SHAPES[mood].length];
            return (
              <span key={i} className="mood-item" style={{ left: `${it.left}%`, top: `${it.top}%`, animationDelay: `${it.delay}s` }}>
                <Shape size={it.size} />
              </span>
            );
          })}
        </div>,
        document.body,
      )}
    </>
  );
}
