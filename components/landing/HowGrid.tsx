"use client";
import { useEffect, useRef, useState } from "react";
import type { Mood } from "@/lib/cards/types";
import type { Step } from "./content";

/**
 * How it works as four small screens that act out the real Creator: a pointer moves, the words type
 * themselves and the buttons press. The screens play one after the other while the section is on
 * screen; each holds its finished state until its turn comes again. Reduced motion shows every
 * screen finished and still. The screens are decoration; the step titles and texts carry the meaning.
 */

/** One screen's turn, in ms. Four turns make one loop. */
const TURN_MS = 4200;
const LOOP_MS = TURN_MS * 4;
const TICK_MS = 80;

type Box = { x: number; y: number; w: number; h: number };
type Part =
  | ({ kind: "label"; text: string } & Pick<Box, "x" | "y">)
  | ({ kind: "field"; text: string; focus: number; from: number; to: number; tall?: boolean; tiles?: boolean } & Box)
  | ({ kind: "chip"; text: string; on?: number } & Box)
  | ({ kind: "button"; text: string; press?: number; hold?: [number, number]; ghost?: boolean } & Box)
  | ({ kind: "link"; show: number; copy: number } & Box)
  | ({ kind: "note"; text: string; show: number } & Pick<Box, "x" | "y" | "w">)
  | ({ kind: "player"; show: number } & Box);
/** Where the pointer is from `at` on; `click` presses it for a moment, `hold` keeps it pressed. */
type Way = { at: number; x: number; y: number; click?: boolean; holdTo?: number };
interface Screen {
  heading: string;
  parts: Part[];
  pointer: Way[];
}

const START: Way = { at: 0, x: 86, y: 96 };

const SCREENS: Record<Mood, Screen[]> = {
  wish: [
    {
      heading: "Who is it for?",
      parts: [
        { kind: "label", text: "Recipient's name", x: 6, y: 29 },
        { kind: "field", text: "Mia", focus: 600, from: 800, to: 1300, x: 6, y: 36, w: 88, h: 15 },
        { kind: "label", text: "Occasion", x: 6, y: 57 },
        { kind: "chip", text: "Christmas", on: 1900, x: 6, y: 64, w: 40, h: 14 },
        { kind: "chip", text: "Halloween", x: 50, y: 64, w: 40, h: 14 },
        { kind: "button", text: "Next", press: 2800, x: 62, y: 84, w: 32, h: 12 },
      ],
      pointer: [START, { at: 400, x: 30, y: 44, click: true }, { at: 1600, x: 25, y: 71, click: true }, { at: 2500, x: 78, y: 90, click: true }],
    },
    {
      heading: "What do you want to say?",
      parts: [
        { kind: "label", text: "Opening text", x: 6, y: 29 },
        { kind: "field", text: "Merry Christmas, Mia!", focus: 500, from: 700, to: 1700, x: 6, y: 36, w: 88, h: 15 },
        { kind: "label", text: "Final message", x: 6, y: 57 },
        { kind: "field", text: "Love you to the moon and back.", focus: 2100, from: 2300, to: 3500, tall: true, x: 6, y: 64, w: 88, h: 24 },
      ],
      pointer: [START, { at: 300, x: 44, y: 44, click: true }, { at: 1900, x: 44, y: 76, click: true }],
    },
    {
      heading: "Preview it privately",
      parts: [
        { kind: "button", text: "Full preview", press: 700, x: 6, y: 27, w: 88, h: 13 },
        { kind: "player", show: 900, x: 6, y: 45, w: 88, h: 50 },
      ],
      pointer: [START, { at: 400, x: 50, y: 34, click: true }, { at: 1500, x: 90, y: 98 }],
    },
    {
      heading: "Seal and send",
      parts: [
        { kind: "button", text: "Seal & publish", press: 600, x: 6, y: 27, w: 88, h: 14 },
        { kind: "link", show: 1100, copy: 2100, x: 6, y: 50, w: 88, h: 14 },
        { kind: "note", text: "Link copied. Send it to Mia.", show: 2300, x: 6, y: 72, w: 88 },
      ],
      pointer: [START, { at: 300, x: 50, y: 34, click: true }, { at: 1700, x: 82, y: 57, click: true }],
    },
  ],
  dread: [
    {
      heading: "Who is the victim?",
      parts: [
        { kind: "label", text: "Recipient's name", x: 6, y: 29 },
        { kind: "field", text: "Mia", focus: 600, from: 800, to: 1300, x: 6, y: 36, w: 88, h: 15 },
        { kind: "label", text: "Occasion", x: 6, y: 57 },
        { kind: "chip", text: "Christmas", on: 1900, x: 6, y: 64, w: 40, h: 14 },
        { kind: "chip", text: "Halloween", x: 50, y: 64, w: 40, h: 14 },
        { kind: "button", text: "Next", press: 2800, x: 62, y: 84, w: 32, h: 12 },
      ],
      pointer: [START, { at: 400, x: 30, y: 44, click: true }, { at: 1600, x: 25, y: 71, click: true }, { at: 2500, x: 78, y: 90, click: true }],
    },
    {
      heading: "Hide the secret word",
      parts: [
        { kind: "label", text: "Secret word", x: 6, y: 29 },
        { kind: "field", text: "MOON", focus: 500, from: 700, to: 1400, tiles: true, x: 6, y: 36, w: 88, h: 15 },
        { kind: "label", text: "Clue", x: 6, y: 57 },
        { kind: "field", text: "What rises over the garden at night?", focus: 2000, from: 2200, to: 3600, tall: true, x: 6, y: 64, w: 88, h: 24 },
      ],
      pointer: [START, { at: 300, x: 44, y: 44, click: true }, { at: 1800, x: 44, y: 76, click: true }],
    },
    {
      heading: "Rehearse the fright",
      parts: [
        { kind: "button", text: "Preview the wrong answer", press: 700, x: 6, y: 27, w: 88, h: 13 },
        { kind: "player", show: 900, x: 6, y: 45, w: 88, h: 50 },
      ],
      pointer: [START, { at: 400, x: 50, y: 34, click: true }, { at: 1500, x: 90, y: 98 }],
    },
    {
      heading: "Hold to seal",
      parts: [
        { kind: "button", text: "Hold to seal", hold: [600, 2000], x: 6, y: 27, w: 88, h: 14 },
        { kind: "link", show: 2200, copy: 3100, x: 6, y: 50, w: 88, h: 14 },
        { kind: "note", text: "Sealed. Now wait.", show: 3300, x: 6, y: 72, w: 88 },
      ],
      pointer: [START, { at: 300, x: 50, y: 34, holdTo: 2000 }, { at: 2600, x: 82, y: 57, click: true }],
    },
  ],
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const typed = (text: string, t: number, from: number, to: number) => text.slice(0, Math.round(text.length * clamp01((t - from) / (to - from))));
const pos = (b: Pick<Box, "x" | "y"> & Partial<Box>) => ({ left: `${b.x}%`, top: `${b.y}%`, width: b.w === undefined ? undefined : `${b.w}%`, height: b.h === undefined ? undefined : `${b.h}%` });

function pointerAt(ways: Way[], t: number) {
  let way = ways[0];
  for (const w of ways) if (w.at <= t) way = w;
  const pressed = (way.click && t >= way.at + 300 && t < way.at + 520) || (way.holdTo !== undefined && t >= way.at + 300 && t < way.holdTo);
  return { x: way.x, y: way.y, pressed };
}

/** The player inside the preview screen: the Wish letter plays; Dread spells, slips, then the hand print. */
function Player({ mood, t, show }: { mood: Mood; t: number; show: number }) {
  const on = t >= show;
  if (mood === "wish") {
    return (
      <span className="hw-player hw-player-wish" data-on={on || undefined}>
        <span className="hw-letter">
          <span className="hw-letter-text">{typed("Merry Christmas, Mia!", t, show + 400, show + 1500)}</span>
        </span>
        <span className="hw-progress">
          <i style={{ width: `${clamp01((t - show) / (TURN_MS - show)) * 100}%` }} />
        </span>
      </span>
    );
  }
  const board = "ABCDEFGHIJKLM";
  const slip = t >= show + 1500;
  const dark = t >= show + 2100;
  return (
    <span className="hw-player hw-player-dread" data-on={on || undefined} data-dark={dark || undefined}>
      <span className="hw-board">
        {board.split("").map((l) => (
          <span key={l} className="hw-board-l">
            {l}
          </span>
        ))}
        <span className="hw-planchette" data-slip={slip || undefined} />
      </span>
      <span className="hw-wrong">
        <svg className="hw-print" viewBox="0 0 60 70" aria-hidden="true">
          <path d="M18 66c-6-6-9-16-8-26l-1-16c0-3 4-4 5-1l2 14 1-26c0-3 5-3 5 0l1 24 2-28c0-3 5-3 5 0l0 28 3-24c0-3 5-3 5 0l-1 28 5-12c1-3 5-2 5 1l-5 22c-2 8-6 13-12 16z" />
        </svg>
        <span className="hw-wrong-text">Wrong, Mia.</span>
      </span>
    </span>
  );
}

function MockScreen({ mood, screen, t, playing }: { mood: Mood; screen: Screen; t: number; playing: boolean }) {
  const p = pointerAt(screen.pointer, t);
  return (
    <div className="hw-screen" aria-hidden="true">
      <span className="hw-bar">
        <i />
        <i />
        <i />
        <span>wishanddread.app/create</span>
      </span>
      <span className="hw-heading">{screen.heading}</span>
      {screen.parts.map((part, i) => {
        switch (part.kind) {
          case "label":
            return (
              <span key={i} className="hw-label" style={pos(part)}>
                {part.text}
              </span>
            );
          case "field": {
            const focused = t >= part.focus && t < part.to + 600;
            const text = typed(part.text, t, part.from, part.to);
            return (
              <span key={i} className={`hw-field${part.tall ? " hw-field-tall" : ""}`} data-focus={focused || undefined} style={pos(part)}>
                {part.tiles ? (
                  <span className="hw-tiles">
                    {text.split("").map((c, j) => (
                      <b key={j}>{c}</b>
                    ))}
                  </span>
                ) : (
                  text
                )}
                {focused && <span className="hw-caret" />}
              </span>
            );
          }
          case "chip":
            return (
              <span key={i} className="hw-chip" data-on={(part.on !== undefined && t >= part.on) || undefined} style={pos(part)}>
                {part.text}
              </span>
            );
          case "button": {
            const pressed = (part.press !== undefined && t >= part.press && t < part.press + 260) || (part.hold !== undefined && t >= part.hold[0] && t < part.hold[1]);
            const fill = part.hold ? clamp01((t - part.hold[0]) / (part.hold[1] - part.hold[0])) : 0;
            return (
              <span key={i} className="hw-button" data-pressed={pressed || undefined} style={pos(part)}>
                {part.hold && <i className="hw-fill" style={{ width: `${fill * 100}%` }} />}
                <span>{fill >= 1 ? "Sealed" : part.text}</span>
              </span>
            );
          }
          case "link":
            return (
              <span key={i} className="hw-link" data-on={t >= part.show || undefined} style={pos(part)}>
                <span className="hw-url">wishanddread.app/c/7Kq2…</span>
                <span className="hw-copy" data-done={t >= part.copy || undefined}>
                  {t >= part.copy ? "Copied" : "Copy link"}
                </span>
              </span>
            );
          case "note":
            return (
              <span key={i} className="hw-note" data-on={t >= part.show || undefined} style={pos(part)}>
                {part.text}
              </span>
            );
          case "player":
            return (
              <span key={i} className="hw-player-box" style={pos(part)}>
                <Player mood={mood} t={t} show={part.show} />
              </span>
            );
        }
      })}
      <svg className="hw-pointer" data-on={playing || undefined} data-pressed={p.pressed || undefined} style={{ left: `${p.x}%`, top: `${p.y}%` }} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 2l14 11-6 1 4 7-3 2-4-7-5 4z" />
      </svg>
    </div>
  );
}

export function HowGrid({ mood, steps }: { mood: Mood; steps: Step[] }) {
  const root = useRef<HTMLOListElement>(null);
  const [clock, setClock] = useState(-1);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    let start = 0;
    let shown = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        // The first callback always comes: with motion, the screens start empty and fill in turn by turn.
        setClock((c) => (c < 0 ? 0 : c));
        if (entry.isIntersecting && !timer) {
          // Resume where it paused, so the loop never jumps back while the visitor scrolls.
          start = performance.now() - shown;
          timer = setInterval(() => {
            shown = performance.now() - start;
            setClock(shown);
          }, TICK_MS);
        } else if (!entry.isIntersecting && timer) {
          clearInterval(timer);
          timer = null;
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (timer) clearInterval(timer);
    };
  }, []);

  return (
    <ol ref={root} className={`hw hw-${mood}`} data-key="how-grid">
      {steps.map((s, i) => {
        // Before the first tick (and with reduced motion) every screen shows its finished state.
        const local = clock < 0 ? TURN_MS : (((clock - i * TURN_MS) % LOOP_MS) + LOOP_MS) % LOOP_MS;
        const started = clock >= i * TURN_MS;
        const t = clock < 0 || !started ? (clock < 0 ? TURN_MS : 0) : Math.min(local, TURN_MS);
        const playing = clock >= 0 && started && local < TURN_MS;
        return (
          <li key={s.title} className="hw-step" data-playing={playing || undefined}>
            <MockScreen mood={mood} screen={SCREENS[mood][i]} t={t} playing={playing} />
            <h3 className="hw-title">
              <span className="hw-num" aria-hidden="true">
                {i + 1}
              </span>
              {s.title}
            </h3>
            <p className="hw-body">{s.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
