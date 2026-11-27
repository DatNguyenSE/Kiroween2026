"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FONT_PRESETS, type TextStyle } from "@/lib/cards/types";
import { clampCenter, fractionToPixels, nudge, type Rect } from "@/lib/layout";

export function fontFamily(id: TextStyle["font"]): string {
  return FONT_PRESETS.find((f) => f.id === id)?.family ?? FONT_PRESETS[0].family;
}

interface Props {
  text: string;
  style: TextStyle;
  frame: Rect | null;
  /** When set, the text can be dragged and nudged with the arrow keys. */
  onMove?: (pos: { x: number; y: number }) => void;
  label?: string;
  testId?: string;
}

/**
 * Text positioned in fractions of the visible frame (Requirement 3.5). Font
 * size scales with frame height, so the layout survives resizes (3.6).
 * Drag and keyboard moves go through the same clamp (3.7, 22.3).
 */
export function StageText({ text, style, frame, onMove, label, testId }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number; id: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const boxFraction = useCallback(() => {
    const el = ref.current;
    if (!el || !frame || !frame.width || !frame.height) return { w: 0, h: 0 };
    return { w: el.offsetWidth / frame.width, h: el.offsetHeight / frame.height };
  }, [frame]);

  const commit = useCallback(
    (x: number, y: number) => {
      if (!onMove) return;
      onMove(clampCenter(x, y, boxFraction()));
    },
    [onMove, boxFraction],
  );

  // Keep the stored position inside bounds when text, size or frame change.
  useEffect(() => {
    if (!onMove || !frame) return;
    const c = clampCenter(style.x, style.y, boxFraction());
    if (Math.abs(c.x - style.x) > 0.0005 || Math.abs(c.y - style.y) > 0.0005) onMove(c);
  }, [text, style.size, style.font, style.x, style.y, frame, onMove, boxFraction]);

  if (!frame) return null;
  const pos = fractionToPixels(frame, style.x, style.y);
  const css: React.CSSProperties = {
    left: pos.left,
    top: pos.top,
    fontFamily: fontFamily(style.font),
    fontSize: Math.max(10, style.size * frame.height),
    color: style.color,
    maxWidth: frame.width * 0.86,
  };

  if (!onMove) {
    return (
      <div ref={ref} className="stage-text" style={css} data-testid={testId}>
        {text}
      </div>
    );
  }

  const toFraction = (clientX: number, clientY: number) => {
    const parent = ref.current?.offsetParent as HTMLElement | null;
    const r = parent?.getBoundingClientRect();
    if (!r) return null;
    return { x: (clientX - r.left - frame.x) / frame.width, y: (clientY - r.top - frame.y) / frame.height };
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={`${label ?? "Text"} position. Drag it, or use the arrow keys. Hold Shift for bigger steps.`}
      aria-valuetext={`${Math.round(style.x * 100)}% from left, ${Math.round(style.y * 100)}% from top`}
      aria-valuenow={Math.round(style.y * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      data-testid={testId}
      className={`stage-text draggable${dragging ? " dragging" : ""}`}
      style={css}
      onPointerDown={(e) => {
        const f = toFraction(e.clientX, e.clientY);
        if (!f) return;
        e.preventDefault();
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          // Some browsers refuse capture for synthetic or already-released pointers.
        }
        drag.current = { dx: f.x - style.x, dy: f.y - style.y, id: e.pointerId };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (!drag.current || drag.current.id !== e.pointerId) return;
        const f = toFraction(e.clientX, e.clientY);
        if (f) commit(f.x - drag.current.dx, f.y - drag.current.dy);
      }}
      onPointerUp={(e) => {
        if (drag.current?.id === e.pointerId) drag.current = null;
        setDragging(false);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setDragging(false);
      }}
      onKeyDown={(e) => {
        const next = nudge(style, e.key, e.shiftKey);
        if (next) {
          e.preventDefault();
          commit(next.x, next.y);
        }
      }}
    >
      {text}
    </div>
  );
}
