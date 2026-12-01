"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import type { Mood, TextStyle } from "@/lib/cards/types";
import { BurnCanvas } from "./BurnCanvas";
import { ChristmasDarkLetter, ChristmasLetter, ChristmasScare } from "./card-art";
import { HalloweenDarkLetter, HalloweenLetter, HalloweenScare } from "./card-art-halloween";
import type { SfxName } from "./sfx";
import { StageText } from "./StageText";
import { useFrame, usePrefersReducedMotion } from "./useFrame";
import "./animated-card.css";

export type CardTheme = "christmas" | "halloween";
/**
 * rise: the letter comes up out of the envelope, which lies down behind it (38.3).
 * letter: the greeting with the opening text. With a Ritual, the letter rests here while the Recipient acts.
 * Dread only (36.3), after the ritual: scare (the Card_Jumpscare lunges at once), bleed (the letter returns
 * and its words bleed into the Ghost_Text), burn (the paper burns black), dark (the dark letter with the
 * Ghost_Text in blood).
 */
export type CardPhase = "rise" | "letter" | "scare" | "bleed" | "burn" | "dark";

/** How the Dread transition time is shared out (36.5): scare, bleed, burn. The dark letter gets what is left. */
export const BURN_TIMING = { riseMs: 1300, scareMs: 1100, bleedMs: 1100, burnMs: 2300 } as const;

/** The jumpscare preview shows the resting letter this long before the scare. */
const PREVIEW_LEAD_MS = 400;
/** The dark letter's blood, on the pale candle-lit patch of the dark letter (animated-card.css `.ac-dark`). */
export const GHOST_RED = "#b3191f";
/** A brighter blood for the Ghost_Text over a dark video, with a dark outline (globals.css `.ghost-on-video`). */
export const GHOST_RED_VIDEO = "#e3242b";

interface Props {
  theme: CardTheme;
  mood: Mood;
  text: string;
  /** Dread: the Ghost_Text (Requirement 42) shown in the bleed and on the dark letter. Defaults to `text`. */
  ghostText?: string;
  style: TextStyle;
  /** The letter, including the rise (36.2). */
  letterMs: number;
  /** Dread: scare + bleed + burn + dark letter. 0 for Wish. */
  transitionMs: number;
  /**
   * start: the letter (then, with no ritual, the Dread part). scare: the jumpscare preview, a short look at
   * the letter and then the scare. afterRitual: the Dread part, from the scare, on the letter that rested
   * during the ritual (the component stays mounted).
   */
  startAt?: "start" | "scare" | "afterRitual";
  /**
   * Set when a Ritual follows the letter: fires at letterMs, and the card rests on the letter instead of
   * running on. A Wish card ends there; the ritual's reward is its ending.
   */
  onLetterEnd?: () => void;
  onEnd?: () => void;
  sfx?: (name: SfxName) => void;
  /** Creator editor: no timers, the letter at rest, and the text can be dragged. */
  still?: boolean;
  onMove?: (p: { x: number; y: number }) => void;
  testId?: string;
}

/** The drawings for each theme: the letter, the Card_Jumpscare and the dark letter. */
const ART: Record<CardTheme, { Letter: ComponentType; Scare: ComponentType; Dark: ComponentType }> = {
  christmas: { Letter: ChristmasLetter, Scare: ChristmasScare, Dark: ChristmasDarkLetter },
  halloween: { Letter: HalloweenLetter, Scare: HalloweenScare, Dark: HalloweenDarkLetter },
};

/** Falling snow (Christmas) or drifting sparkles (Halloween), fixed so every render matches. */
const FLAKES = Array.from({ length: 34 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 2 + ((i * 7) % 4),
  dur: 7 + ((i * 13) % 7),
  delay: -((i * 11) % 9),
  drift: ((i % 5) - 2) * 6,
}));

const ORDER: CardPhase[] = ["rise", "letter", "scare", "bleed", "burn", "dark"];

type Step = [at: number, next: CardPhase | "end" | "letterEnd", sound?: SfxName];

/** The Dread part from t0: scare, bleed, burn, dark letter, end (36.3, 36.5). */
function dreadSteps(t0: number, transitionMs: number): Step[] {
  const { scareMs, bleedMs, burnMs } = BURN_TIMING;
  return [
    [t0, "scare", "sting"],
    [t0 + scareMs, "bleed"],
    [t0 + scareMs + bleedMs, "burn", "burn"],
    [t0 + scareMs + bleedMs + burnMs, "dark"],
    [t0 + transitionMs, "end"],
  ];
}

export function AnimatedCard({
  theme,
  mood,
  text,
  ghostText,
  style,
  letterMs,
  transitionMs,
  startAt = "start",
  onLetterEnd,
  onEnd,
  sfx,
  still = false,
  onMove,
  testId = "animated-card",
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useFrame(ref, 9 / 16);
  const reduced = usePrefersReducedMotion();
  const dread = mood === "dread" && transitionMs > 0;
  const ritual = onLetterEnd !== undefined;
  const [phase, setPhase] = useState<CardPhase>(still || (startAt !== "start" && dread) ? "letter" : "rise");
  const onEndRef = useRef(onEnd);
  const onLetterEndRef = useRef(onLetterEnd);
  const sfxRef = useRef(sfx);
  useEffect(() => {
    onEndRef.current = onEnd;
    onLetterEndRef.current = onLetterEnd;
    sfxRef.current = sfx;
  });

  // One schedule per start point, from the card's durations (36.2, 36.5). The card stays mounted through
  // the ritual, so `afterRitual` continues on the resting letter.
  useEffect(() => {
    if (still) return;
    let steps: Step[];
    if (startAt === "afterRitual") {
      steps = dread ? dreadSteps(0, transitionMs) : [[0, "end"]];
    } else if (startAt === "scare" && dread) {
      steps = dreadSteps(PREVIEW_LEAD_MS, transitionMs);
    } else {
      steps = [[BURN_TIMING.riseMs, "letter"]];
      if (ritual) steps.push([letterMs, "letterEnd"]);
      else if (dread) steps.push(...dreadSteps(letterMs, transitionMs));
      else steps.push([letterMs, "end"]);
    }
    const timers = steps.map(([at, next, sound]) =>
      setTimeout(() => {
        if (sound) sfxRef.current?.(sound);
        if (next === "end") onEndRef.current?.();
        else if (next === "letterEnd") onLetterEndRef.current?.();
        else setPhase(next);
      }, at),
    );
    return () => timers.forEach(clearTimeout);
  }, [still, startAt, dread, ritual, letterMs, transitionMs]);

  const past = (p: CardPhase) => ORDER.indexOf(phase) >= ORDER.indexOf(p);
  const { Letter, Scare, Dark } = ART[theme];
  const ghost = ghostText ?? text;
  const darkStyle: TextStyle = { ...style, color: GHOST_RED };
  // The words stay on the letter under the scare, so the bleed starts from them.
  const showText = phase === "letter" || phase === "scare" || phase === "bleed" || phase === "burn";
  const bleeding = phase === "bleed" || phase === "burn";

  return (
    <div
      ref={ref}
      className={`ac ac-${theme} ac-${mood} ac-phase-${phase}${reduced ? " ac-reduced" : ""}${still ? " ac-still" : ""}`}
      data-phase={phase}
      data-testid={testId}
    >
      <div className="ac-bg" aria-hidden="true">
        {!past("dark") &&
          FLAKES.map((f, i) => (
            <i
              key={i}
              className="ac-flake"
              style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, ["--drift" as string]: `${f.drift}px` }}
            />
          ))}
      </div>
      {phase === "rise" && <span className="ac-env-back" aria-hidden="true" />}
      <div className="ac-letter" aria-hidden="true">
        <Letter />
      </div>
      {phase === "rise" && <span className="ac-env-front" aria-hidden="true" />}

      {showText && (
        <div className={`ac-words${bleeding ? " ac-bleeding" : ""}`}>
          {/* The opening text, then (bleed) it runs and fades while the Ghost_Text surfaces in its place. */}
          {phase !== "burn" && (
            <div className={phase === "bleed" ? "ghost-out" : undefined}>
              <StageText text={text} style={style} frame={frame} onMove={onMove} label="Opening text" testId={still ? "editor-overlay" : "overlay-text"} />
            </div>
          )}
          {bleeding && (
            <div className="ghost-in">
              <StageText text={ghost} style={style} frame={frame} testId="ghost-text" />
            </div>
          )}
          {bleeding && frame && <BleedDrips x={style.x} y={style.y} size={style.size} under=".ghost-in > .stage-text" />}
        </div>
      )}

      {past("burn") && <BurnCanvas durationMs={BURN_TIMING.burnMs} still={reduced} />}
      {past("burn") && !past("dark") && !reduced && <Embers />}

      {phase === "scare" && (
        <div className="ac-scare" aria-hidden="true">
          <Scare />
        </div>
      )}

      {phase === "dark" && (
        <div className="ac-dark">
          <div className="ac-letter" aria-hidden="true">
            <Dark />
          </div>
          <div className="ac-ash" aria-hidden="true">
            {FLAKES.slice(0, 18).map((f, i) => (
              <i key={i} className="ac-flake" style={{ left: `${f.left}%`, width: f.size - 1, height: f.size - 1, animationDuration: `${f.dur + 6}s`, animationDelay: `${f.delay}s` }} />
            ))}
          </div>
          <StageText text={ghost} style={darkStyle} frame={frame} testId="dark-text" />
          {frame && <BleedDrips x={style.x} y={style.y} size={style.size} still under='[data-testid="dark-text"]' />}
        </div>
      )}
    </div>
  );
}

/**
 * Blood running down from under the words (36.4). Positions are fractions of the stage. The Ghost_Text can
 * run to more lines than the opening text, so the drips start under the measured bottom of the text named
 * by `under` (a selector inside the same layer), with the one-line estimate as the fallback.
 */
function BleedDrips({ x, y, size, still = false, under }: { x: number; y: number; size: number; still?: boolean; under: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    const text = box?.parentElement?.querySelector<HTMLElement>(under);
    if (!box) return;
    if (!text) {
      box.style.removeProperty("--drip-top");
      return;
    }
    // The text is centered on its position (translate -50%), so its bottom is top + half its height.
    const fontPx = parseFloat(getComputedStyle(text).fontSize) || 0;
    box.style.setProperty("--drip-top", `${text.offsetTop + text.offsetHeight / 2 - fontPx * 0.1}px`);
  });
  const drips = [
    [-0.3, 0.7, 0.05],
    [-0.19, 1.15, 0.35],
    [-0.08, 0.55, 0.15],
    [0.04, 1.4, 0.5],
    [0.13, 0.8, 0.1],
    [0.24, 1.05, 0.42],
    [0.32, 0.6, 0.25],
  ];
  return (
    <div ref={ref} className={`ac-drips${still ? " ac-drips-still" : ""}`} aria-hidden="true">
      {drips.map(([dx, len, delay], i) => (
        <i
          key={i}
          style={{
            left: `${(x + dx * 0.9) * 100}%`,
            top: `var(--drip-top, ${(y + size * 0.45) * 100}%)`,
            ["--len" as string]: `${len * 14}%`,
            animationDelay: `${delay}s`,
          }}
        />
      ))}
    </div>
  );
}

/** Sparks lifting off the burn front. */
function Embers() {
  return (
    <div className="ac-embers" aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => (
        <i key={i} style={{ left: `${8 + ((i * 53) % 84)}%`, top: `${30 + ((i * 29) % 60)}%`, animationDelay: `${(i % 8) * 0.18}s` }} />
      ))}
    </div>
  );
}
