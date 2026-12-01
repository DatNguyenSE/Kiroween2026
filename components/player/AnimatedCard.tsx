"use client";

import { useEffect, useRef, useState } from "react";
import type { Mood, TextStyle } from "@/lib/cards/types";
import { BurnCanvas } from "./BurnCanvas";
import { ChristmasDarkLetter, ChristmasLetter, ChristmasScare } from "./card-art";
import { HalloweenLetter } from "./card-art-halloween";
import type { SfxName } from "./sfx";
import { StageText } from "./StageText";
import { useFrame, usePrefersReducedMotion } from "./useFrame";
import "./animated-card.css";

export type CardTheme = "christmas" | "halloween";
/**
 * rise: the letter comes up out of the envelope, which lies down behind it (38.3).
 * letter: the greeting with the opening text.
 * Dread only (36.3): bleed (the words run with blood), burn, scare (the Card_Jumpscare), dark (the dark letter).
 */
export type CardPhase = "rise" | "letter" | "bleed" | "burn" | "scare" | "dark";

/** How the Dread transition time is shared out (36.5). The dark letter gets what is left. */
export const BURN_TIMING = { riseMs: 1300, bleedMs: 1100, burnMs: 2300, scareMs: 1100 } as const;

interface Props {
  theme: CardTheme;
  mood: Mood;
  text: string;
  style: TextStyle;
  /** The letter, including the rise (36.2). */
  letterMs: number;
  /** Dread: bleed + burn + scare + dark letter. 0 for Wish. */
  transitionMs: number;
  /** `scare` starts the Dread card at the bleed (the jumpscare preview). */
  startAt?: "start" | "scare";
  onEnd?: () => void;
  sfx?: (name: SfxName) => void;
  /** Creator editor: no timers, the letter at rest, and the text can be dragged. */
  still?: boolean;
  onMove?: (p: { x: number; y: number }) => void;
  testId?: string;
}

const Letter = ({ theme }: { theme: CardTheme }) => (theme === "christmas" ? <ChristmasLetter /> : <HalloweenLetter />);

/** Falling snow (Christmas) or drifting sparkles (Halloween), fixed so every render matches. */
const FLAKES = Array.from({ length: 34 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 2 + ((i * 7) % 4),
  dur: 7 + ((i * 13) % 7),
  delay: -((i * 11) % 9),
  drift: ((i % 5) - 2) * 6,
}));

export function AnimatedCard({ theme, mood, text, style, letterMs, transitionMs, startAt = "start", onEnd, sfx, still = false, onMove, testId = "animated-card" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useFrame(ref, 9 / 16);
  const reduced = usePrefersReducedMotion();
  const dread = mood === "dread" && transitionMs > 0;
  const [phase, setPhase] = useState<CardPhase>(still ? "letter" : startAt === "scare" && dread ? "letter" : "rise");
  const onEndRef = useRef(onEnd);
  const sfxRef = useRef(sfx);
  useEffect(() => {
    onEndRef.current = onEnd;
    sfxRef.current = sfx;
  });

  // One schedule for the whole card, from its durations (36.2, 36.5).
  useEffect(() => {
    if (still) return;
    const steps: Array<[number, CardPhase | "end", SfxName?]> = [];
    let t = 0;
    if (startAt === "scare" && dread) {
      t = 400;
    } else {
      steps.push([BURN_TIMING.riseMs, "letter"]);
      t = letterMs;
    }
    if (dread) {
      const { bleedMs, burnMs, scareMs } = BURN_TIMING;
      steps.push([t, "bleed"]);
      steps.push([t + bleedMs, "burn", "burn"]);
      steps.push([t + bleedMs + burnMs, "scare", "sting"]);
      steps.push([t + bleedMs + burnMs + scareMs, "dark"]);
      t += transitionMs;
    }
    steps.push([t, "end"]);
    const timers = steps.map(([at, next, sound]) =>
      setTimeout(() => {
        if (sound) sfxRef.current?.(sound);
        if (next === "end") onEndRef.current?.();
        else setPhase(next);
      }, at),
    );
    return () => timers.forEach(clearTimeout);
  }, [still, startAt, dread, letterMs, transitionMs]);

  const order: CardPhase[] = ["rise", "letter", "bleed", "burn", "scare", "dark"];
  const past = (p: CardPhase) => order.indexOf(phase) >= order.indexOf(p);
  const darkStyle: TextStyle = { ...style, color: "#b3191f" };
  const showText = phase === "letter" || phase === "bleed" || phase === "burn";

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
        <Letter theme={theme} />
      </div>
      {phase === "rise" && <span className="ac-env-front" aria-hidden="true" />}

      {showText && (
        <div className={`ac-words${past("bleed") ? " ac-bleeding" : ""}`}>
          <StageText text={text} style={style} frame={frame} onMove={onMove} label="Opening text" testId={still ? "editor-overlay" : "overlay-text"} />
          {past("bleed") && frame && <BleedDrips x={style.x} y={style.y} size={style.size} />}
        </div>
      )}

      {past("burn") && <BurnCanvas durationMs={BURN_TIMING.burnMs} still={reduced} />}
      {past("burn") && !past("dark") && !reduced && <Embers />}

      {phase === "scare" && (
        <div className="ac-scare" aria-hidden="true">
          <ChristmasScare />
        </div>
      )}

      {phase === "dark" && (
        <div className="ac-dark">
          <div className="ac-letter" aria-hidden="true">
            {/* Only Christmas burns: the Halloween Dread Template is a video (35.4). */}
            <ChristmasDarkLetter />
          </div>
          <div className="ac-ash" aria-hidden="true">
            {FLAKES.slice(0, 18).map((f, i) => (
              <i key={i} className="ac-flake" style={{ left: `${f.left}%`, width: f.size - 1, height: f.size - 1, animationDuration: `${f.dur + 6}s`, animationDelay: `${f.delay}s` }} />
            ))}
          </div>
          <StageText text={text} style={darkStyle} frame={frame} testId="dark-text" />
          {frame && <BleedDrips x={style.x} y={style.y} size={style.size} still />}
        </div>
      )}
    </div>
  );
}

/** Blood running down from under the words (36.4). Positions are fractions of the stage. */
function BleedDrips({ x, y, size, still = false }: { x: number; y: number; size: number; still?: boolean }) {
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
    <div className={`ac-drips${still ? " ac-drips-still" : ""}`} aria-hidden="true">
      {drips.map(([dx, len, delay], i) => (
        <i
          key={i}
          style={{
            left: `${(x + dx * 0.9) * 100}%`,
            top: `${(y + size * 0.45) * 100}%`,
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
