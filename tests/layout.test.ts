import { describe, expect, it } from "vitest";
import { clampCenter, fractionToPixels, nudge, pixelsToFraction, SAFE_INSET, videoFrameRect } from "@/lib/layout";

describe("text layout model (Req 3.5–3.7)", () => {
  it("excludes letterbox bars for a landscape clip in a portrait stage", () => {
    const f = videoFrameRect({ width: 360, height: 640 }, 16 / 9);
    expect(f.width).toBe(360);
    expect(f.height).toBeCloseTo(202.5);
    expect(f.y).toBeCloseTo((640 - 202.5) / 2);
  });

  it("excludes pillarbox bars for a portrait clip in a wide stage", () => {
    const f = videoFrameRect({ width: 1000, height: 500 }, 9 / 16);
    expect(f.height).toBe(500);
    expect(f.x).toBeCloseTo((1000 - 281.25) / 2);
  });

  it("round-trips fractions through pixels on any frame", () => {
    for (const frame of [videoFrameRect({ width: 390, height: 693 }, 9 / 16), videoFrameRect({ width: 300, height: 533 }, 16 / 9)]) {
      const px = fractionToPixels(frame, 0.3, 0.7);
      const back = pixelsToFraction(frame, px.left, px.top);
      expect(back.x).toBeCloseTo(0.3, 6);
      expect(back.y).toBeCloseTo(0.7, 6);
    }
  });

  it("keeps the whole text box inside the safe inset", () => {
    const box = { w: 0.5, h: 0.1 };
    const c = clampCenter(-3, 9, box);
    expect(c.x - box.w / 2).toBeGreaterThanOrEqual(SAFE_INSET - 1e-9);
    expect(c.y + box.h / 2).toBeLessThanOrEqual(1 - SAFE_INSET + 1e-9);
    expect(clampCenter(NaN, 0.5, box).x).toBe(0.5);
    expect(clampCenter(0.1, 0.5, { w: 1.2, h: 0.1 }).x).toBe(0.5);
  });

  it("random moves always land inside bounds", () => {
    for (let i = 0; i < 500; i++) {
      const box = { w: Math.random() * 0.8, h: Math.random() * 0.4 };
      const c = clampCenter(Math.random() * 3 - 1, Math.random() * 3 - 1, box);
      expect(c.x - box.w / 2).toBeGreaterThanOrEqual(SAFE_INSET - 1e-3);
      expect(c.x + box.w / 2).toBeLessThanOrEqual(1 - SAFE_INSET + 1e-3);
      expect(c.y - box.h / 2).toBeGreaterThanOrEqual(SAFE_INSET - 1e-3);
      expect(c.y + box.h / 2).toBeLessThanOrEqual(1 - SAFE_INSET + 1e-3);
    }
  });

  it("arrow keys nudge by 1%, Shift by 5%", () => {
    expect(nudge({ x: 0.5, y: 0.5 }, "ArrowRight", false)).toEqual({ x: 0.51, y: 0.5 });
    expect(nudge({ x: 0.5, y: 0.5 }, "ArrowUp", true)).toEqual({ x: 0.5, y: 0.45 });
    expect(nudge({ x: 0.5, y: 0.5 }, "Enter", false)).toBeNull();
  });
});
