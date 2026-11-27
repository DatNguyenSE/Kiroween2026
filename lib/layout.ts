/**
 * Text layout model (design.md, Text Layout Model). Positions are fractions
 * of the visible video frame, which excludes letterbox bars (Requirement 3.5).
 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const SAFE_INSET = 0.04;
export const KEY_STEP = 0.01;
export const KEY_STEP_LARGE = 0.05;

/** The rectangle a video with this aspect ratio occupies under object-fit: contain. */
export function videoFrameRect(container: { width: number; height: number }, videoAspect: number): Rect {
  if (!(videoAspect > 0) || container.width <= 0 || container.height <= 0) {
    return { x: 0, y: 0, width: container.width, height: container.height };
  }
  const containerAspect = container.width / container.height;
  if (containerAspect > videoAspect) {
    const width = container.height * videoAspect;
    return { x: (container.width - width) / 2, y: 0, width, height: container.height };
  }
  const height = container.width / videoAspect;
  return { x: 0, y: (container.height - height) / 2, width: container.width, height };
}

export function fractionToPixels(frame: Rect, fx: number, fy: number): { left: number; top: number } {
  return { left: frame.x + fx * frame.width, top: frame.y + fy * frame.height };
}

export function pixelsToFraction(frame: Rect, left: number, top: number): { x: number; y: number } {
  return { x: frame.width ? (left - frame.x) / frame.width : 0.5, y: frame.height ? (top - frame.y) / frame.height : 0.5 };
}

/**
 * Clamp a text box center so the whole box stays inside the frame minus the
 * safe inset. Box size is given as fractions of the frame. If the box is
 * larger than the safe area, it is centered on that axis.
 */
export function clampCenter(x: number, y: number, box: { w: number; h: number }, inset = SAFE_INSET): { x: number; y: number } {
  const clampAxis = (v: number, size: number) => {
    const min = inset + size / 2;
    const max = 1 - inset - size / 2;
    if (min > max) return 0.5;
    if (!Number.isFinite(v)) return 0.5;
    return Math.min(max, Math.max(min, v));
  };
  return { x: round4(clampAxis(x, box.w)), y: round4(clampAxis(y, box.h)) };
}

export function nudge(pos: { x: number; y: number }, key: string, large: boolean): { x: number; y: number } | null {
  const s = large ? KEY_STEP_LARGE : KEY_STEP;
  switch (key) {
    case "ArrowLeft":
      return { x: pos.x - s, y: pos.y };
    case "ArrowRight":
      return { x: pos.x + s, y: pos.y };
    case "ArrowUp":
      return { x: pos.x, y: pos.y - s };
    case "ArrowDown":
      return { x: pos.x, y: pos.y + s };
    default:
      return null;
  }
}

function round4(v: number) {
  return Math.round(v * 10000) / 10000;
}
