"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { BOX } from "@/lib/config";
import { Confetti } from "../rituals/Confetti";
import "../rituals/popper.css";
import "./box.css";

/**
 * The gift box that replaces the envelope (gift box sprint, rituals-contract.md). One box per occasion, the
 * same markup in Wish and Dread until the Player changes `stage`, so the box never gives the mood away.
 *
 * Real photographs (docs/attributions/box.md): one white card box tied with black satin, shot from straight
 * above, gradient-mapped per theme by scripts/prepare-photos-box.ts (deep green and red satin, black and
 * orange satin, cream and gold satin). The photo is the lid top. The sides are paper and satin cut from the
 * same photo, built into a CSS 3D box seen in three-quarter view, so the lid can lift, the camera can swing
 * down onto it, and the paper can peel off to the engraved wood (the spirit board's plank photo) underneath.
 *
 * Stages: closed -> (Wish) opening/open: the lid lifts, light spills out, the occasion surprise, then
 * `onOpened`. (Dread) locked: the lid shudders, a latch clicks, the view moves onto the lid, `onOpened` at
 * the end -> board: the paper burns away, `board` renders in the wood panel, `misses` drives the shake, the
 * blood ribbon and the bleeding card -> burst: the lid blows off (the Player mounts the Hand_Scare over it).
 *
 * The background is the Player's (`--box-light`); the box is transparent around its edges. Reduced motion:
 * every change is an opacity change.
 */

export type BoxTheme = "christmas" | "halloween" | "congrats";
export type BoxStage = "closed" | "opening" | "open" | "locked" | "board" | "burst";

export interface GiftBoxProps {
  theme: BoxTheme;
  mood: "wish" | "dread";
  stage: BoxStage;
  misses: 0 | 1 | 2 | 3;
  recipientName: string;
  /** null: anonymous. */
  senderName: string | null;
  cardText: string;
  ghostText: string;
  reduced: boolean;
  sfx: (name: string) => void;
  /** The "Open the box" button. */
  onOpenRequest: () => void;
  /** Wish: after the surprise. Dread: at the end of `locked`. */
  onOpened: () => void;
  /** Rendered inside the lid's engraved wood panel at stage "board". */
  board?: ReactNode;
  /**
   * The open box as a still backdrop behind the Wish final card: the lid lifted, the light and the surprise,
   * with no card, no button, no sounds and no timers. Hidden from assistive technology. Use with `stage="open"`.
   */
  backdrop?: boolean;
}

const PHOTO = "/photo/box";
/** The lid photo is 1146 x 744. */
const LID_RATIO = 1146 / 744;

/** A fixed-seed generator, so particles are the same on the server, the client and every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const SNOW = (() => {
  const r = seeded(1224);
  return Array.from({ length: 38 }, () => ({ x: r() * 100, s: 2 + r() * 4, t: 3.2 + r() * 3, d: -r() * 3, w: 6 + r() * 16, o: 0.5 + r() * 0.5 }));
})();

const CANDY = (() => {
  const r = seeded(1031);
  const colors = ["#e8742a", "#7c4bb0", "#f1c232", "#5f9e4f", "#d9443f", "#f3efe6"];
  return Array.from({ length: 14 }, (_, i) => ({
    c: colors[i % colors.length],
    tx: (r() * 2 - 1) * 150,
    rise: -(90 + r() * 110),
    fall: 40 + r() * 120,
    rot: (r() * 2 - 1) * 540,
    d: r() * 0.25,
    sx: 18 + r() * 64,
    sy: 10 + r() * 60,
  }));
})();

/** Letters of the card text that bleed at the first miss: about one in nine, never spaces. */
function bleeds(i: number) {
  return (i * 7 + 3) % 9 === 0;
}

/** Words and the spaces between them, each with its offset in the text; `i` is the word number, -1 for spaces. */
function splitWords(text: string) {
  const out: { w: string; start: number; i: number }[] = [];
  let at = 0;
  let n = 0;
  for (const w of text.split(/(\s+)/)) {
    if (w) out.push({ w, start: at, i: /^\s+$/.test(w) ? -1 : n++ });
    at += w.length;
  }
  return out;
}

/** The card text as the misses bend it: a few bleeding letters at 1, half the words swapped for the Ghost_Text at 2. */
function CardText({ text, ghost, misses }: { text: string; ghost: string; misses: number }) {
  if (misses <= 0) return <>{text}</>;
  const ghostWords = ghost.split(/\s+/).filter(Boolean);
  const parts = splitWords(text);
  const words = parts.filter((p) => p.i >= 0).length;
  // A short card (5 words or fewer) is taken over whole at the second miss: half of a few words would cut the
  // Ghost_Text mid-sentence and often drop the recipient's name.
  if (misses >= 2 && ghostWords.length && words <= 5) return <span className="gbx-ghost">{ghost}</span>;
  // At the second miss the second half of the card is overwritten by the Ghost_Text, read in order.
  const half = Math.ceil(words / 2);
  return (
    <>
      {parts.map(({ w, start, i }, k) => {
        if (i < 0) return w;
        if (misses >= 2 && i >= half && ghostWords.length) {
          return i - half < ghostWords.length ? (
            <span key={k} className="gbx-ghost">
              {ghostWords[i - half]}
            </span>
          ) : null;
        }
        return (
          <span key={k}>
            {[...w].map((ch, j) =>
              bleeds(start + j) && /\p{L}/u.test(ch) ? (
                <span key={j} className="gbx-bleed">
                  {ch}
                </span>
              ) : (
                ch
              ),
            )}
          </span>
        );
      })}
    </>
  );
}

/** One layer of lid paper, turned upright on portrait screens so the lid fills a tall stage. */
function LidPaper({ src, className }: { src: string; className?: string }) {
  return (
    <span className={`gbx-paper ${className ?? ""}`} aria-hidden="true">
      <span className="gbx-paper-img" style={{ backgroundImage: `url(${src})` }} />
    </span>
  );
}

function Surprise({ theme, reduced }: { theme: BoxTheme; reduced: boolean }) {
  if (theme === "christmas") {
    return (
      <div className="gbx-surprise gbx-surprise-christmas" aria-hidden="true">
        <div className="gbx-snow">
          {SNOW.map((f, i) => (
            <span key={i} style={{ "--x": `${f.x}%`, "--s": `${f.s}px`, "--t": `${f.t}s`, "--d": `${f.d}s`, "--w": `${f.w}px`, "--o": f.o } as CSSProperties} />
          ))}
        </div>
        <svg className="gbx-star" viewBox="-30 -30 60 60">
          <defs>
            <radialGradient id="gbx-star-glow">
              <stop offset="0" stopColor="#fff6d6" stopOpacity="0.95" />
              <stop offset="0.4" stopColor="#ffd77a" stopOpacity="0.45" />
              <stop offset="1" stopColor="#ffd77a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="gbx-star-fill" x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0" stopColor="#fffbea" />
              <stop offset="0.5" stopColor="#f5cf62" />
              <stop offset="1" stopColor="#c99a45" />
            </linearGradient>
          </defs>
          <circle r="28" fill="url(#gbx-star-glow)" />
          <path
            d="M0 -13L3.4 -4.6L12.4 -4L5.5 1.8L7.6 10.5L0 5.8L-7.6 10.5L-5.5 1.8L-12.4 -4L-3.4 -4.6Z"
            fill="url(#gbx-star-fill)"
            stroke="#fff6d6"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }
  if (theme === "halloween") {
    return (
      <div className="gbx-surprise gbx-surprise-halloween" aria-hidden="true">
        {CANDY.map((c, i) => (
          <span
            key={i}
            className="gbx-candy"
            style={
              {
                "--c": c.c,
                "--tx": `${c.tx}px`,
                "--rise": `${c.rise}px`,
                "--fall": `${c.fall}px`,
                "--rot": `${c.rot}deg`,
                "--d": `${c.d}s`,
                "--sx": `${c.sx}%`,
                "--sy": `${c.sy}%`,
              } as CSSProperties
            }
          >
            <i />
          </span>
        ))}
        <svg className="gbx-ghost-friend" viewBox="0 0 60 70">
          <defs>
            <linearGradient id="gbx-ghost-body" x1="0" y1="0" x2="0.3" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="1" stopColor="#dfe3ee" />
            </linearGradient>
          </defs>
          <path
            d="M30 4C16 4 8 15 8 29V60C8 63 11 64 13 62L18 57L23 62C25 64 27 64 29 62L32 58L36 62C38 64 40 64 42 62L46 57L49 61C51 63 52 62 52 59V29C52 15 44 4 30 4Z"
            fill="url(#gbx-ghost-body)"
          />
          <ellipse cx="22.5" cy="28" rx="3.2" ry="4.4" fill="#2a2433" />
          <ellipse cx="37.5" cy="28" rx="3.2" ry="4.4" fill="#2a2433" />
          <circle cx="23.6" cy="26.4" r="1.1" fill="#fff" />
          <circle cx="38.6" cy="26.4" r="1.1" fill="#fff" />
          <ellipse cx="17" cy="36" rx="3.4" ry="2" fill="#f4a9b8" opacity="0.65" />
          <ellipse cx="43" cy="36" rx="3.4" ry="2" fill="#f4a9b8" opacity="0.65" />
          <path d="M26 37Q30 41 34 37" stroke="#2a2433" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      </div>
    );
  }
  return (
    <div className={`gbx-surprise gbx-surprise-congrats${reduced ? " ritual-reduced" : ""}`} aria-hidden="true">
      <Confetti reduced={reduced} />
    </div>
  );
}

export function GiftBox({
  theme,
  mood,
  stage,
  misses,
  recipientName,
  senderName,
  cardText,
  ghostText,
  reduced,
  sfx,
  onOpenRequest,
  onOpened,
  board,
  backdrop = false,
}: GiftBoxProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const openedRef = useRef(onOpened);
  const sfxRef = useRef(sfx);
  useEffect(() => {
    openedRef.current = onOpened;
    sfxRef.current = sfx;
  });

  // Size the box and the top-down lid from the stage, and the zoom that carries one into the other.
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const fit = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (!cw || !ch) return;
      // The three-quarter view is about 1.2 box widths across, so 0.7 keeps the corners on a 360 px phone.
      const w = Math.min(cw * 0.7, ch * 0.5, 440);
      const portrait = ch > cw * 1.05;
      let fw: number;
      let fh: number;
      if (portrait) {
        fw = Math.min(cw * 0.94, ch * 0.76 / LID_RATIO);
        fh = fw * LID_RATIO;
      } else {
        fw = Math.min(cw * 0.92, ch * 0.74 * LID_RATIO);
        fh = fw / LID_RATIO;
      }
      el.style.setProperty("--w", `${w.toFixed(1)}px`);
      el.style.setProperty("--flat-w", `${fw.toFixed(1)}px`);
      el.style.setProperty("--flat-h", `${fh.toFixed(1)}px`);
      // The lid is 3% wider than the box; on portrait screens it turns 90 degrees, so its width meets the height.
      el.style.setProperty("--zoom", ((portrait ? fh : fw) / (w * 1.03)).toFixed(3));
      el.dataset.orient = portrait ? "portrait" : "landscape";
      // Short phone stages (360 x 740, the judge demo at 390 x 844): the box sits higher, so the card on top
      // stays clear of "Open the box" and the card tag at the foot of the lid stays on the stage.
      el.dataset.fit = portrait && ch < 700 ? "short" : "tall";
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Wish: the lid lifts, the surprise, then onOpened. One timer across `opening` and `open`.
  const isOpen = mood === "wish" && (stage === "opening" || stage === "open");
  useEffect(() => {
    if (!isOpen || backdrop) return;
    sfxRef.current("lidlift");
    const t1 = setTimeout(() => sfxRef.current(theme === "congrats" ? "pop" : "chime"), 650);
    const t2 = setTimeout(() => openedRef.current(), BOX.wishSurpriseMs);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isOpen, theme, backdrop]);

  // Dread: the lid will not lift. A latch clicks, something heavy shifts inside, the view moves onto the lid.
  useEffect(() => {
    if (stage === "locked") {
      sfxRef.current("lockclick");
      const t1 = setTimeout(() => sfxRef.current("thud"), 170);
      const t2 = setTimeout(() => openedRef.current(), BOX.lockedMs);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
    if (stage === "board") {
      const t = setTimeout(() => sfxRef.current("paperpeel"), 200);
      return () => clearTimeout(t);
    }
  }, [stage]);

  // A new wrong letter: something answers from inside the box.
  const lastMisses = useRef(misses);
  useEffect(() => {
    const prev = lastMisses.current;
    lastMisses.current = misses;
    if (misses <= prev) return;
    if (misses === 1) {
      sfxRef.current("scratch");
      const t = setTimeout(() => sfxRef.current("thud"), 520);
      return () => clearTimeout(t);
    }
    if (misses === 2) sfxRef.current("rattle");
  }, [misses]);

  const name = recipientName || "you";
  const flat = stage === "board" || stage === "burst";
  const from = senderName ? `From ${senderName}` : "From someone who knows you";

  return (
    <div
      ref={rootRef}
      className={`gbx gbx-${theme}${reduced ? " is-reduced" : ""}${backdrop ? " is-backdrop" : ""}`}
      data-testid={backdrop ? "gift-box-backdrop" : "gift-box"}
      aria-hidden={backdrop || undefined}
      data-stage={stage}
      data-theme={theme}
      data-misses={misses}
      // The shake keyframes alternate between two names, so every new miss restarts the animation.
      data-shake={misses > 0 && misses < 3 ? (misses % 2 ? "a" : "b") : undefined}
    >
      {!backdrop && <p className="gbx-kicker">A personal greeting from Wish &amp; Dread</p>}

      {/* The box in three-quarter view. */}
      <div className="gbx-view" aria-hidden="true">
        <span className="gbx-shadow" />
        <span className="gbx-light" />
        <div className="gbx-box">
          {/* The inside: four walls and a floor, seen through the mouth once the lid lifts. Each faces inward,
              so only the far walls draw; the outer faces and the lid hide them while the box is closed. */}
          <span className="gbx-face gbx-in gbx-in-back" />
          <span className="gbx-face gbx-in gbx-in-front" />
          <span className="gbx-face gbx-in gbx-in-left" />
          <span className="gbx-face gbx-in gbx-in-right" />
          <span className="gbx-face gbx-floor" />
          <span className="gbx-face gbx-mouth" />
          <span className="gbx-face gbx-back" style={{ backgroundImage: `url(${PHOTO}/side-${theme}.webp)` }} />
          <span className="gbx-face gbx-left" style={{ backgroundImage: `url(${PHOTO}/side-${theme}.webp)` }} />
          <span className="gbx-face gbx-right" style={{ backgroundImage: `url(${PHOTO}/side-${theme}.webp)` }}>
            <span className="gbx-band" style={{ backgroundImage: `url(${PHOTO}/band-${theme}.webp)` }} />
          </span>
          <span className="gbx-face gbx-front" style={{ backgroundImage: `url(${PHOTO}/side-${theme}.webp)` }}>
            <span className="gbx-band" style={{ backgroundImage: `url(${PHOTO}/band-${theme}.webp)` }} />
          </span>
          <div className="gbx-lid">
            <span className="gbx-face gbx-lid-back" style={{ backgroundImage: `url(${PHOTO}/side-${theme}.webp)` }} />
            <span className="gbx-face gbx-lid-left" style={{ backgroundImage: `url(${PHOTO}/side-${theme}.webp)` }} />
            <span className="gbx-face gbx-lid-right" style={{ backgroundImage: `url(${PHOTO}/side-${theme}.webp)` }}>
              <span className="gbx-band" style={{ backgroundImage: `url(${PHOTO}/band-${theme}.webp)` }} />
            </span>
            <span className="gbx-face gbx-lid-front" style={{ backgroundImage: `url(${PHOTO}/side-${theme}.webp)` }}>
              <span className="gbx-band" style={{ backgroundImage: `url(${PHOTO}/band-${theme}.webp)` }} />
            </span>
            <span className="gbx-face gbx-lid-top" style={{ backgroundImage: `url(${PHOTO}/lid-${theme}.webp)` }}>
              {/* A small brass clasp on the ribbon knot. The same markup in both moods; it only shows (and
                  snaps shut) when a Dread lid refuses to lift. */}
              <span className="gbx-clasp">
                <span className="gbx-clasp-shackle" />
                <span className="gbx-clasp-body" />
              </span>
            </span>
          </div>
        </div>
      </div>

      {isOpen && <Surprise theme={theme} reduced={reduced} />}

      {/* The lid from above (Dread). The paper burns away to the engraved wood and the board. */}
      {flat && (
        <div className="gbx-flat">
          <div className="gbx-flat-inside" aria-hidden="true" />
          <div className="gbx-flat-lid">
            <LidPaper src={`${PHOTO}/lid-${theme}.webp`} />
            <LidPaper src={`${PHOTO}/ribbon-blood.webp`} className="gbx-blood-ribbon" />
            <div className="gbx-panel">
              <div className="gbx-panel-wood" aria-hidden="true" />
              <div className="gbx-panel-board">{board}</div>
            </div>
            <LidPaper src={`${PHOTO}/lid-${theme}.webp`} className="gbx-peel" />
            <span className="gbx-burnline" aria-hidden="true" />
          </div>
        </div>
      )}

      {!backdrop && (
        <div className="gbx-card" data-testid="box-card">
          <span className="gbx-card-paper" aria-hidden="true" style={{ backgroundImage: `url(${PHOTO}/card.webp)` }} />
          <div className="gbx-card-to">For {name}</div>
          <p className="gbx-card-text">
            <CardText text={cardText} ghost={ghostText} misses={flat ? misses : 0} />
          </p>
          <div className="gbx-card-from">{from}</div>
        </div>
      )}

      {stage === "closed" && !backdrop && (
        <div className="gbx-actions">
          <button type="button" className="btn btn-primary gbx-open" onClick={onOpenRequest} autoFocus data-testid="open-box">
            Open the box
          </button>
          <p className="hint gbx-hint">A gift for you. Best with sound on.</p>
        </div>
      )}
    </div>
  );
}
