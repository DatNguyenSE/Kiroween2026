"use client";

import { useId } from "react";
import { SIZE_RANGE, TEXT_COLORS_BY_MOOD } from "@/lib/cards/defaults";
import { fontsFor, type Mood, type TextStyle } from "@/lib/cards/types";

interface Props {
  title: string;
  /** Each mood offers only its own fonts and colors (31.2, 31.4). */
  mood: Mood;
  style: TextStyle;
  onChange: (s: TextStyle) => void;
  testPrefix: string;
}

/** Font, size, color and a non-drag position control (Requirement 3.2, 22.3). */
export function StyleControls({ title, mood, style, onChange, testPrefix }: Props) {
  const id = useId();
  const set = (patch: Partial<TextStyle>) => onChange({ ...style, ...patch });
  return (
    <fieldset className="panel" style={{ padding: 14 }}>
      <legend style={{ fontWeight: 700, padding: "0 6px" }}>{title}</legend>
      <div className="style-grid">
        <div className="field">
          <label htmlFor={`${id}-font`}>Font</label>
          <select id={`${id}-font`} value={style.font} onChange={(e) => set({ font: e.target.value as TextStyle["font"] })} data-testid={`${testPrefix}-font`}>
            {fontsFor(mood).map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-size`}>Size</label>
          <input
            id={`${id}-size`}
            type="range"
            min={SIZE_RANGE.min}
            max={SIZE_RANGE.max}
            step={0.002}
            value={style.size}
            onChange={(e) => set({ size: Number(e.target.value) })}
            data-testid={`${testPrefix}-size`}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-x`}>Left to right</label>
          <input id={`${id}-x`} type="range" min={0} max={1} step={0.01} value={style.x} onChange={(e) => set({ x: Number(e.target.value) })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-y`}>Top to bottom</label>
          <input id={`${id}-y`} type="range" min={0} max={1} step={0.01} value={style.y} onChange={(e) => set({ y: Number(e.target.value) })} />
        </div>
      </div>
      <div className="field">
        <span style={{ fontWeight: 700 }} id={`${id}-color`}>
          Color
        </span>
        <div className="swatches" role="group" aria-labelledby={`${id}-color`}>
          {TEXT_COLORS_BY_MOOD[mood].map((c) => (
            <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`Color ${c}`} aria-pressed={style.color === c} onClick={() => set({ color: c })} />
          ))}
          <label className="checkbox" style={{ minHeight: 36 }}>
            <input type="color" value={style.color} onChange={(e) => set({ color: e.target.value })} aria-label="Custom color" />
            <span>Custom</span>
          </label>
        </div>
      </div>
    </fieldset>
  );
}
