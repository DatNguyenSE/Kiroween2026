"use client";

import { useEffect, useRef } from "react";
import { Halo, Horns, MoodHost } from "./mood-art";
import { MOOD_COPY, type Mood } from "./mood-machine";
import "./mood.css";

interface Props {
  /** Called with the click so the caller can start the wash from the picked letter and begin playback in the same tap. */
  onPick: (event: React.MouseEvent<HTMLButtonElement>, mood: Mood) => void;
  onSkip: () => void;
}

interface LetterProps {
  mood: Mood;
  onPick: Props["onPick"];
}

/**
 * One letter on an open palm. The button itself never moves (that keeps the hit area steady); the
 * letter inside floats at rest and bounces on hover or focus.
 */
function Letter({ mood, onPick }: LetterProps) {
  const copy = MOOD_COPY[mood];
  return (
    <button type="button" className={`mood-letter mood-letter-${mood}`} onClick={(e) => onPick(e, mood)} data-testid={`card-${mood}`}>
      <span className="mood-letter-float">
        <span className="mood-letter-bounce">
          <span className="mood-letter-face">
            {mood === "wish" ? <Halo size={36} /> : <Horns size={36} />}
            <span className="mood-card-name">{copy.name}</span>
            <span className="mood-card-tag">{copy.tagline}</span>
            <span className="mood-letter-seal" aria-hidden="true" />
          </span>
        </span>
      </span>
    </button>
  );
}

/**
 * The recipient's choice (Requirement 30): a pale host offers two sealed letters on open palms,
 * Wish on one and Dread on the other. Nothing plays here. The letters are real buttons, so
 * keyboard and screen reader users can pick too.
 */
/** The host and the two letters, shared by the home page and the recipient's letter. */
export function MoodScene({ onPick }: { onPick: Props["onPick"] }) {
  return (
    <div className="mood-scene">
      <MoodHost />
      <Letter mood="wish" onPick={onPick} />
      <Letter mood="dread" onPick={onPick} />
    </div>
  );
}

export function MoodPicker({ onPick, onSkip }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Open Letter has just left the page. Put focus on the question, so a keyboard or screen reader
  // user hears it first and neither letter looks pre-chosen.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section className="mood-picker" data-testid="mood-picker" aria-labelledby="mood-q">
      <h2 id="mood-q" ref={heading} tabIndex={-1} className="mood-heading">
        Choose a letter
      </h2>
      <p className="mood-sub">Your pick sets the mood for what comes next.</p>
      <MoodScene onPick={onPick} />
      <button type="button" className="btn btn-ghost" onClick={onSkip} data-testid="skip">
        Skip to Message
      </button>
    </section>
  );
}
