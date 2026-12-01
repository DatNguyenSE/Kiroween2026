"use client";

import { useEffect, useState, type RefObject } from "react";
import { videoFrameRect, type Rect } from "@/lib/layout";

/**
 * Measures the visible frame inside a container for a given aspect ratio,
 * re-measuring on resize (Requirement 3.6).
 */
export function useFrame(ref: RefObject<HTMLElement | null>, aspect: number): Rect | null {
  const [frame, setFrame] = useState<Rect | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      // Layout size, not getBoundingClientRect: the Card_Fly_In scales the stage with a transform,
      // and a ResizeObserver never fires when a transform ends, so a transformed size would stick.
      const next = videoFrameRect({ width: el.offsetWidth, height: el.offsetHeight }, aspect);
      setFrame((prev) =>
        prev && Math.abs(prev.x - next.x) < 0.5 && Math.abs(prev.y - next.y) < 0.5 && Math.abs(prev.width - next.width) < 0.5 && Math.abs(prev.height - next.height) < 0.5
          ? prev
          : next,
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, aspect]);
  return frame;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}
