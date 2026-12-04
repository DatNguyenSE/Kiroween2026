"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BOX, SPIRIT } from "@/lib/config";
import { CardArt } from "./CardArt";
import "@fontsource/amatic-sc/latin-400.css";
import "@fontsource/amatic-sc/latin-700.css";
import "@fontsource/amatic-sc/latin-ext-700.css";
import "@fontsource/amatic-sc/vietnamese-400.css";
import "@fontsource/amatic-sc/vietnamese-700.css";
import "./carton.css";

/**
 * The carton box on the table (rituals contract, "Carton box sprint"). Photo layers from
 * scripts/prepare-carton.ts share one 1200 x 800 canvas, so the closed box, the open body, the flaps, the
 * head, the front wall and the fingers swap without a jump. Motion is CSS; timers follow `stage`.
 *
 *   <CartonScene theme mood stage light recipientName senderName cardText reduced sfx
 *                onOpenRequest onStageDone board />
 *
 * Root `data-testid="carton"` with data-stage and data-theme. The card on the lid is real DOM (`box-card`):
 * an illustrated greeting card (CardArt) whose front is a button (`box-card-turn`) showing the opening text,
 * "For", "From" and a small footer. Tapping it lifts the card and flips it to its back, which holds the only
 * open control (`open-box`, "Open the box"); Escape or a tap on the back turns it over again. `closed`
 * renders the same markup in both moods. Reduced motion: opacity only, same timings.
 */
export type CartonTheme = "christmas" | "halloween";
export type CartonStage = "closed" | "jolt" | "opening" | "open" | "back" | "front" | "head" | "backHead" | "lettered" | "letterDrop" | "burst";

export interface CartonSceneProps {
  theme: CartonTheme;
  mood: "wish" | "dread";
  stage: CartonStage;
  /** 0 dark, 1 the photos as taken, up to 1.2 brighter. Dims the room and the box (not the controls). */
  light: number;
  recipientName: string;
  /** null: anonymous. */
  senderName: string | null;
  cardText: string;
  reduced: boolean;
  sfx: (name: string) => void;
  /** The "Open the box" button. */
  onOpenRequest: () => void;
  /** Called once per timed stage: jolt, opening, front, head, backHead, lettered, letterDrop. */
  onStageDone: (stage: CartonStage) => void;
  /** Rendered at the front of the table during `back` (the spirit board), and dimmed and inert during `backHead`. */
  board?: ReactNode;
}

/** Stage lengths in ms (onStageDone fires after these). */
export const CARTON_MS = {
  jolt: 600,
  opening: BOX.wishSurpriseMs,
  front: 900,
  /** Flaps 0 to 450, head rise 200 to 1000, fingers 900 to 1150, stare 1000 to 2900 with a tilt at 1800. */
  head: 2900,
  /** The same head rise and stare, from the far box behind the board. */
  backHead: 2900,
  /** The card lifts for 600 ms, then holds for SPIRIT.tooEasyHoldMs. */
  lettered: 600 + SPIRIT.tooEasyHoldMs,
  letterDrop: 1000,
} as const;

/** Flip to true once scripts/prepare-carton.ts has built garland-closed.webp and garland-open.webp. */
const HAS_GARLAND = false;

const P = "/photo/carton";
const OPEN_STAGES: CartonStage[] = ["opening", "open", "head", "backHead", "lettered", "burst"];
/** Stages that put the box at the far end of the table. `burst` keeps the place the head rose from. */
const FAR_STAGES: CartonStage[] = ["back", "backHead"];

/** turned: lifted off the lid toward the viewer and flipped to its back, which holds "Open the box". */
type CardPos = "lid" | "turned" | "aside" | "raised" | "gone";

/** The small line at the foot of every card front, the same for every template and both moods. */
const CARD_FOOTER = "This gift is just for you.";
/** The back of every card, above "Open the box". */
const CARD_BACK_LINE = "Something is waiting inside.";

const SNOW = (() => {
  let s = 1224;
  const r = () => ((s = (s * 1664525 + 1013904223) % 4294967296), s / 4294967296);
  return Array.from({ length: 34 }, () => ({ x: r() * 100, s: 2 + r() * 4, t: 3.4 + r() * 3, d: -r() * 3, w: 6 + r() * 16, o: 0.45 + r() * 0.5 }));
})();

const CANDY = (() => {
  let s = 1031;
  const r = () => ((s = (s * 1664525 + 1013904223) % 4294967296), s / 4294967296);
  const colors = ["#c8642a", "#6c3f9a", "#d9ad2e", "#4f8a45", "#b93a36", "#e9e2d2"];
  return Array.from({ length: 12 }, (_, i) => ({
    c: colors[i % colors.length],
    tx: (r() * 2 - 1) * 46,
    rise: -(14 + r() * 16),
    fall: 18 + r() * 8,
    rot: (r() * 2 - 1) * 540,
    d: r() * 0.3,
  }));
})();

function Surprise({ theme }: { theme: CartonTheme }) {
  if (theme === "christmas") {
    return (
      <div className="cs-surprise" aria-hidden="true">
        <div className="cs-snow">
          {SNOW.map((f, i) => (
            <span key={i} style={{ "--x": `${f.x}%`, "--s": `${f.s}px`, "--t": `${f.t}s`, "--d": `${f.d}s`, "--w": `${f.w}px`, "--o": f.o } as CSSProperties} />
          ))}
        </div>
        <svg className="cs-star" viewBox="-30 -30 60 60">
          <defs>
            <radialGradient id="cs-star-glow">
              <stop offset="0" stopColor="#fff6d6" stopOpacity="0.9" />
              <stop offset="0.4" stopColor="#ffd77a" stopOpacity="0.4" />
              <stop offset="1" stopColor="#ffd77a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="cs-star-fill" x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0" stopColor="#fffbea" />
              <stop offset="0.5" stopColor="#f0c95a" />
              <stop offset="1" stopColor="#b98a3c" />
            </linearGradient>
          </defs>
          <circle r="28" fill="url(#cs-star-glow)" />
          <path
            d="M0 -13L3.4 -4.6L12.4 -4L5.5 1.8L7.6 10.5L0 5.8L-7.6 10.5L-5.5 1.8L-12.4 -4L-3.4 -4.6Z"
            fill="url(#cs-star-fill)"
            stroke="#fff6d6"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }
  return (
    <div className="cs-surprise" aria-hidden="true">
      {CANDY.map((c, i) => (
        <span
          key={i}
          className="cs-candy"
          style={{ "--c": c.c, "--tx": `${c.tx}cqw`, "--rise": `${c.rise}cqw`, "--fall": `${c.fall}cqw`, "--rot": `${c.rot}deg`, "--d": `${c.d}s` } as CSSProperties}
        >
          <i />
        </span>
      ))}
      <svg className="cs-ghost" viewBox="0 0 60 70">
        <defs>
          <linearGradient id="cs-ghost-body" x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#d9dde8" />
          </linearGradient>
        </defs>
        <path
          d="M30 4C16 4 8 15 8 29V60C8 63 11 64 13 62L18 57L23 62C25 64 27 64 29 62L32 58L36 62C38 64 40 64 42 62L46 57L49 61C51 63 52 62 52 59V29C52 15 44 4 30 4Z"
          fill="url(#cs-ghost-body)"
        />
        <ellipse cx="22.5" cy="28" rx="3.2" ry="4.4" fill="#2a2433" />
        <ellipse cx="37.5" cy="28" rx="3.2" ry="4.4" fill="#2a2433" />
        <circle cx="23.6" cy="26.4" r="1.1" fill="#fff" />
        <circle cx="38.6" cy="26.4" r="1.1" fill="#fff" />
        <ellipse cx="17" cy="36" rx="3.4" ry="2" fill="#f4a9b8" opacity="0.6" />
        <ellipse cx="43" cy="36" rx="3.4" ry="2" fill="#f4a9b8" opacity="0.6" />
        <path d="M26 37Q30 41 34 37" stroke="#2a2433" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export function CartonScene({ theme, mood, stage, light, recipientName, senderName, cardText, reduced, sfx, onOpenRequest, onStageDone, board }: CartonSceneProps) {
  const cb = useRef({ sfx, onStageDone });
  useEffect(() => {
    cb.current = { sfx, onStageDone };
  });

  // The card leaves the lid at the first open and never comes back after it dropped into the box.
  const [dropped, setDropped] = useState(false);
  // The card lifted and turned to its back (closed stage only).
  const [turned, setTurned] = useState(false);
  // Once turned, turning back plays the flip too (never on the first load).
  const [everTurned, setEverTurned] = useState(false);
  const turnRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const wasTurned = useRef(false);
  useEffect(() => {
    // Focus follows the card: the back's button once turned, the front again once turned back.
    // The back turns visible half-way through the flip; slow frames can delay that, so try until it takes.
    const ids: number[] = [];
    const focusWhenShown = (el: HTMLElement | null, tries: number) => {
      if (!el || tries <= 0) return;
      el.focus({ preventScroll: true });
      if (document.activeElement !== el) ids.push(window.setTimeout(() => focusWhenShown(el, tries - 1), 100));
    };
    if (turned) ids.push(window.setTimeout(() => focusWhenShown(openRef.current, 20), reduced ? 0 : 300));
    else if (wasTurned.current) ids.push(window.setTimeout(() => focusWhenShown(turnRef.current, 20), reduced ? 0 : 300));
    wasTurned.current = turned;
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [turned, reduced]);
  const [far, setFar] = useState(FAR_STAGES.includes(stage));
  const [prevStage, setPrevStage] = useState(stage);
  if (prevStage !== stage) {
    setPrevStage(stage);
    if (stage === "letterDrop") setDropped(true);
    if (stage === "closed") setDropped(false);
    if (stage !== "closed") {
      setTurned(false);
      setEverTurned(false);
    }
    if (FAR_STAGES.includes(stage)) setFar(true);
    else if (stage !== "burst") setFar(false);
  }

  useEffect(() => {
    const play = (n: string, at: number) =>
      window.setTimeout(() => {
        try {
          cb.current.sfx(n);
        } catch {
          /* sound is optional */
        }
      }, at);
    const done = (at: number) => window.setTimeout(() => cb.current.onStageDone(stage), at);
    let ids: number[] = [];
    switch (stage) {
      case "jolt":
        ids = [play("thud", 40), done(CARTON_MS.jolt)];
        break;
      case "opening":
        ids = [play("creak", 60), play("lidlift", 260), ...(mood === "wish" ? [play("chime", 800)] : []), done(CARTON_MS.opening)];
        break;
      case "front":
        ids = [done(CARTON_MS.front)];
        break;
      case "head":
        ids = [play("creak", 40), done(CARTON_MS.head)];
        break;
      case "backHead":
        ids = [play("creak", 40), done(CARTON_MS.backHead)];
        break;
      case "lettered":
        ids = [play("lidlift", 200), done(CARTON_MS.lettered)];
        break;
      case "letterDrop":
        ids = [play("thud", 780), done(CARTON_MS.letterDrop)];
        break;
    }
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [stage, mood]);

  const open = OPEN_STAGES.includes(stage);
  const card: CardPos =
    stage === "lettered"
      ? "raised"
      : stage === "letterDrop" || dropped
        ? "gone"
        : open
          ? "aside"
          : stage === "closed" && turned
            ? "turned"
            : "lid";
  const isTurned = card === "turned";
  const name = recipientName.trim() || "you";
  const from = senderName ? `From ${senderName}` : "From someone who knows you";
  // 1 shows the photos as taken; up to 1.2 brightens them (the Wish opening).
  const l = Math.max(0, Math.min(1.2, Number.isFinite(light) ? light : 1));
  const showSurprise = mood === "wish" && (stage === "opening" || stage === "open");

  return (
    <div
      className={`cs cs-${theme}${reduced ? " is-reduced" : ""}`}
      data-testid="carton"
      data-stage={stage}
      data-theme={theme}
      data-open={open || undefined}
      data-far={far || undefined}
      data-card={card}
      data-turn={isTurned ? "back" : everTurned && stage === "closed" ? "front" : undefined}
      style={{ "--light": l } as CSSProperties}
    >
      <div className="cs-plate">
        <div className="cs-lit cs-rooms" aria-hidden="true">
          <span className="cs-room cs-room-tall" style={{ backgroundImage: `url(${P}/table.webp)` }} />
        <span className="cs-room cs-room-wide" style={{ backgroundImage: `url(${P}/table-wide.webp)` }} />
        </div>
        {/* key={stage} in reduced motion restarts the fade-in, so position changes read as a crossfade. */}
        <div className="cs-box" key={reduced ? stage : "box"}>
          <div className="cs-lit cs-layers" aria-hidden="true">
          <span aria-hidden="true" className="cs-l cs-closed" style={{ backgroundImage: `url(${P}/box-closed.webp)` }} />
          {HAS_GARLAND && theme === "christmas" && <span aria-hidden="true" className="cs-l cs-garland-closed" style={{ backgroundImage: `url(${P}/garland-closed.webp)` }} />}
          <span aria-hidden="true" className="cs-l cs-body" style={{ backgroundImage: `url(${P}/box-open-body.webp)` }} />
          <span className="cs-glow" aria-hidden="true" />
          <span aria-hidden="true" className="cs-l cs-head" style={{ backgroundImage: `url(${P}/head.webp)` }} />
          <span aria-hidden="true" className="cs-l cs-front" style={{ backgroundImage: `url(${P}/box-open-front.webp)` }} />
          {HAS_GARLAND && theme === "christmas" && <span aria-hidden="true" className="cs-l cs-garland-open" style={{ backgroundImage: `url(${P}/garland-open.webp)` }} />}
          <span aria-hidden="true" className="cs-l cs-fingers" style={{ backgroundImage: `url(${P}/fingers.webp)` }} />
          <span aria-hidden="true" className="cs-l cs-flap cs-flap-l" style={{ backgroundImage: `url(${P}/flap-left.webp)` }} />
          <span aria-hidden="true" className="cs-l cs-flap cs-flap-r" style={{ backgroundImage: `url(${P}/flap-right.webp)` }} />
          </div>
          {showSurprise && <Surprise theme={theme} />}
          <div className="cs-cardwrap">
            <div className="cs-card" data-testid="box-card">
              <button
                ref={turnRef}
                type="button"
                className="cs-face cs-face-front"
                data-testid="box-card-turn"
                disabled={stage !== "closed"}
                inert={isTurned}
                autoFocus={stage === "closed"}
                onClick={() => {
                  setTurned(true);
                  setEverTurned(true);
                }}
              >
                <CardArt theme={theme} />
                <span className="cs-card-words">
                  <span className="cs-card-to">For {name}</span>
                  <span className="cs-card-text">{cardText}</span>
                  <span className="cs-card-from">{from}</span>
                  <span className="cs-card-foot">{CARD_FOOTER}</span>
                </span>
                <span className="visually-hidden"> Turn the card over.</span>
              </button>
              {stage === "closed" && (
                // A tap on the paper (not the button) or Escape turns the card back to its front.
                <div
                  className="cs-face cs-face-back"
                  inert={!isTurned}
                  onClick={(e) => {
                    if (e.target === e.currentTarget) setTurned(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setTurned(false);
                  }}
                >
                  <p className="cs-back-to">For {name}</p>
                  <p className="cs-back-line">{CARD_BACK_LINE}</p>
                  <button ref={openRef} type="button" className="btn cs-open" onClick={onOpenRequest} data-testid="open-box">
                    Open the box
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <span className="cs-cold" aria-hidden="true" />

      {(stage === "back" || stage === "backHead") && board != null && (
        // The demon's two hints, written on the wall above the far box in the board's letter colour.
        <div className={`cs-hints${stage === "backHead" ? " is-locked" : ""}`} data-testid="spirit-hints">
          <p>Don&apos;t trust the demon.</p>
          <p>The opposite of a lie is the truth.</p>
        </div>
      )}
      {(stage === "back" || stage === "backHead") && board != null && (
        <div className={`cs-board${stage === "backHead" ? " is-locked" : ""}`} inert={stage === "backHead"}>
          {board}
        </div>
      )}

      <span className="cs-dark" aria-hidden="true" />

    </div>
  );
}

export default CartonScene;
