"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BOX, SPIRIT } from "@/lib/config";
import "@fontsource/patrick-hand/latin-400.css";
import "@fontsource/patrick-hand/latin-ext-400.css";
import "@fontsource/patrick-hand/vietnamese-400.css";
import "@fontsource/caveat/latin-400.css";
import "@fontsource/caveat/latin-ext-400.css";
import "./carton.css";

/**
 * The carton box on the table (rituals contract, "Carton box sprint"). Photo layers from
 * scripts/prepare-carton.ts share one 1200 x 800 canvas, so the closed box, the open body, the flaps, the
 * head, the front wall and the fingers swap without a jump. Motion is CSS; timers follow `stage`.
 *
 *   <CartonScene theme mood stage light recipientName senderName cardText reduced sfx
 *                onOpenRequest onStageDone board />
 *
 * Root `data-testid="carton"` with data-stage, data-theme and data-card. The greeting card (`box-card`) lies
 * on the table beside the box, front up; it is one button (`box-card-turn`). The first tap holds it up in
 * the middle of the screen (front), the next turns it over (back: "For", the opening text and "From" on the
 * team's art), and further taps turn it back and forth. Once the back has shown, "Open the gift"
 * (`open-box`) breathes softly under the card; only that button opens the box, and the card goes back to the
 * table. `closed` renders the same markup in both moods. Reduced motion: no travel or turn, opacity only.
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
  /** The sincere final message, written on the letter that jumps out of the box after the right key. */
  finalMessage: string;
  reduced: boolean;
  sfx: (name: string) => void;
  /** Sounds of the card itself (lifted, turned over). The card tap is the first gesture, so this one also
   *  turns sound on. */
  cardSfx: (name: string) => void;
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
  /** The right key: the box opens, the letter jumps out (letterPop) and covers the box for SPIRIT.tooEasyHoldMs,
   *  then vanishes at once. The head has risen behind it. */
  letterPop: 500,
  lettered: 500 + SPIRIT.tooEasyHoldMs,
  /** The head after the letter: already up, it stares for 2 s, then the hand. */
  headAfterLetter: 2000,
  /** A wrong word on the board: the screen shakes this long before the far box opens. */
  missShake: 500,
  letterDrop: 1000,
} as const;

/** Flip to true once scripts/prepare-carton.ts has built garland-closed.webp and garland-open.webp. */
const HAS_GARLAND = false;

const P = "/photo/carton";
const OPEN_STAGES: CartonStage[] = ["opening", "open", "head", "backHead", "lettered", "burst"];
/** Stages that put the box at the far end of the table. `burst` keeps the place the head rose from. */
const FAR_STAGES: CartonStage[] = ["back", "backHead"];

/**
 * Where the greeting card is: lying on the table beside the box (`table`), held up in the middle of the
 * screen showing its front or its back (`front`, `back`), held up with the message while the right key opens
 * the box (`raised`), or gone into the box (`gone`).
 */
type CardPos = "table" | "front" | "back" | "raised" | "gone";

/** The team's card faces (scripts/prepare-cards.ts), the same for both moods. */
const CARD = "/photo/card";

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

/**
 * The letter that jumps out of the box after the right key: a heavy cream card with a dark border (deep green
 * for Christmas, plum for Halloween), the occasion printed small at the foot, and the sender's final message
 * handwritten (Caveat). It covers the box and the head rising behind it, and vanishes at once when the stage
 * moves on.
 */
function FinalLetter({ theme, name, message, senderName }: { theme: CartonTheme; name: string; message: string; senderName: string | null }) {
  return (
    <div className="cs-letter" data-testid="box-letter">
      <div className="cs-letter-sheet">
        <p className="cs-letter-head">{theme === "halloween" ? "Happy Halloween" : "Merry Christmas"}</p>
        {/* "Dear Kiroween judges," rather than "Dear the Kiroween judges,". */}
        <p className="cs-letter-dear">Dear {name.replace(/^the\s+/i, "")},</p>
        <p className="cs-letter-body">{message}</p>
        <p className="cs-letter-sign">{senderName ? `With love, ${senderName}` : "With love, someone who knows you"}</p>
      </div>
    </div>
  );
}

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

export function CartonScene({ theme, mood, stage, light, recipientName, senderName, cardText, finalMessage, reduced, sfx, cardSfx, onOpenRequest, onStageDone, board }: CartonSceneProps) {
  const cb = useRef({ sfx, onStageDone });
  useEffect(() => {
    cb.current = { sfx, onStageDone };
  });
  // The head after the letter is already up when the letter vanishes (no rise), see CARTON_MS.headAfterLetter.
  const [headNow, setHeadNow] = useState(false);

  // The card on the table. It drops into the box at letterDrop and is back on the table at the next closed box.
  const [dropped, setDropped] = useState(false);
  // closed only: lying on the table, or held up in the middle of the screen showing its front or its back.
  const [view, setView] = useState<"table" | "front" | "back">("table");
  // Once the back has been shown, "Open the gift" stays under the card while it is held up.
  const [seenBack, setSeenBack] = useState(false);
  const [far, setFar] = useState(FAR_STAGES.includes(stage));
  const [prevStage, setPrevStage] = useState(stage);
  if (prevStage !== stage) {
    setHeadNow(stage === "head" && prevStage === "lettered");
    setPrevStage(stage);
    if (stage === "letterDrop") setDropped(true);
    if (stage === "closed") setDropped(false);
    if (stage !== "closed") {
      setView("table");
      setSeenBack(false);
    }
    if (FAR_STAGES.includes(stage)) setFar(true);
    else if (stage !== "burst") setFar(false);
  }
  // The scene stays invisible until its stylesheet is applied and the room, the closed box and the card are
  // decoded, then shows all at once: the closed box is simply on the table. Without this a slow load could
  // show the photos one by one, or the open box and flaps for a frame before carton.css hides them.
  const rootRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    let raf = 0;
    const urls = [`${P}/table-${theme}.webp`, `${P}/table-wide-${theme}.webp`, `${P}/box-closed.webp`, `${CARD}/${theme}-front.webp`];
    const images = Promise.all(
      urls.map((src) => {
        const img = new Image();
        img.src = src;
        return img.decode().catch(() => undefined);
      }),
    );
    const styled = new Promise<void>((resolve) => {
      const check = () => {
        const el = rootRef.current;
        if (!live) return;
        // carton.css sets `container-type: size` on the root; until then the layers are unstyled.
        if (el && getComputedStyle(el).containerType === "size") resolve();
        else raf = requestAnimationFrame(check);
      };
      check();
    });
    // Never hold the scene back for long: a broken image must not hide the box.
    const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 4000));
    void Promise.race([Promise.all([images, styled]), timeout]).then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
      cancelAnimationFrame(raf);
    };
  }, [theme]);
  // The card on the table takes focus while the box is closed, without scrolling the room to reach it.
  const cardHitRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (stage === "closed") cardHitRef.current?.focus({ preventScroll: true });
  }, [stage]);
  // Keyboard users see the focus ring on the card; pointer users do not (it has focus from the start).
  const [kbd, setKbd] = useState(false);
  useEffect(() => {
    const onKey = () => setKbd(true);
    const onPointer = () => setKbd(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, []);
  const tapCard = () => {
    if (stage !== "closed") return;
    if (view === "table") {
      cardSfx("cardlift");
      setView("front");
    } else if (view === "front") {
      cardSfx("cardflip");
      setView("back");
      setSeenBack(true);
    } else {
      cardSfx("cardflip");
      setView("front");
    }
  };
  const openGift = () => {
    // The card goes back down onto the table as the box opens.
    cardSfx("cardlift");
    onOpenRequest();
  };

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
        // After the letter the head is simply there when the letter vanishes: a sting, no creak, no rise.
        ids = headNow ? [play("sting", 0), done(CARTON_MS.headAfterLetter)] : [play("creak", 40), done(CARTON_MS.head)];
        break;
      case "backHead":
        // A wrong word on the board: the screen shakes first, then the far box creaks open.
        ids = [play("thud", 0), play("creak", CARTON_MS.missShake + 40), done(CARTON_MS.missShake + CARTON_MS.backHead)];
        break;
      case "lettered":
        ids = [play("lidlift", 60), play("paperpeel", CARTON_MS.letterPop - 120), done(CARTON_MS.lettered)];
        break;
      case "letterDrop":
        ids = [play("thud", 780), done(CARTON_MS.letterDrop)];
        break;
    }
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [stage, mood, headNow]);

  const open = OPEN_STAGES.includes(stage);
  const card: CardPos =
    stage === "letterDrop" || dropped ? "gone" : stage === "closed" ? view : "table";
  const held = card === "front" || card === "back";
  const turnLabel = card === "table" ? "Pick up the card" : "Turn the card over";
  const name = recipientName.trim() || "you";
  const from = senderName ? `From ${senderName}` : "From someone who knows you";
  // 1 shows the photos as taken; up to 1.2 brightens them (the Wish opening).
  const l = Math.max(0, Math.min(1.2, Number.isFinite(light) ? light : 1));
  const showSurprise = mood === "wish" && (stage === "opening" || stage === "open");

  return (
    <div
      className={`cs cs-${theme}${reduced ? " is-reduced" : ""}${kbd ? " is-kbd" : ""}${headNow ? " is-head-now" : ""}`}
      data-testid="carton"
      data-stage={stage}
      data-theme={theme}
      data-open={open || undefined}
      data-far={far || undefined}
      data-card={card}
      data-ready={ready || undefined}
      ref={rootRef}
      style={{ "--light": l, background: "#070504" } as CSSProperties}
    >
      {/* The root stays dark over the page; the photos fade in together once ready. Inline, so it holds even
          before carton.css arrives. */}
      <div className="cs-plate" style={{ opacity: ready ? 1 : 0, transition: reduced ? undefined : "opacity 0.35s ease" }}>
        <div className="cs-lit cs-rooms" aria-hidden="true">
          {/* One decorated room per theme, the same table in the same place (scripts/prepare-carton.ts rooms). */}
          <span className="cs-room cs-room-tall" style={{ backgroundImage: `url(${P}/table-${theme}.webp)` }} />
          <span className="cs-room cs-room-wide" style={{ backgroundImage: `url(${P}/table-wide-${theme}.webp)` }} />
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
          {stage === "lettered" && <FinalLetter theme={theme} name={name} message={finalMessage} senderName={senderName} />}
        </div>
        {/* The greeting card: on the table beside the box, or held up in the middle of the screen. */}
        <div className="cs-tcard" data-testid="box-card" data-view={card}>
          <span className="cs-tcard-shadow" aria-hidden="true" />
          <div className="cs-tcard-flip">
            <div className="cs-tface cs-tface-front">
              {/* eslint-disable-next-line @next/next/no-img-element -- a small team image, sized by the card */}
              <img src={`${CARD}/${theme}-front.webp`} alt="" draggable={false} />
            </div>
            <div className="cs-tface cs-tface-back">
              {/* eslint-disable-next-line @next/next/no-img-element -- a small team image, sized by the card */}
              <img src={`${CARD}/${theme}-back.webp`} alt="" draggable={false} />
              <div className="cs-tcard-msg">
                <p className="cs-card-to">For {name}</p>
                <p className="cs-card-text">{cardText}</p>
                <p className="cs-card-from">{from}</p>
              </div>
            </div>
          </div>
          <button
            type="button"
            className="cs-tcard-hit"
            data-testid="box-card-turn"
            aria-label={turnLabel}
            disabled={stage !== "closed"}
            ref={cardHitRef}
            onClick={tapCard}
          />
        </div>
        {stage === "closed" && held && seenBack && (
          <button type="button" className="cs-gift-open" onClick={openGift} data-testid="open-box">
            Open the gift
          </button>
        )}
      </div>      <span className="cs-cold" aria-hidden="true" />

      {(stage === "back" || stage === "backHead") && board != null && (
        // The demon's two hints, written on the wall above the far box in the board's letter colour.
        <div className={`cs-hints${stage === "backHead" ? " is-locked" : ""}`} data-testid="spirit-hints">
          <p>Hint: Do not trust the devil.</p>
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
