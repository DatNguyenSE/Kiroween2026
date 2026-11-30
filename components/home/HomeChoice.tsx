"use client";

import Link from "next/link";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { TopBar } from "../TopBar";
import { initialMoodState, MOOD_COPY, moodReducer, type Mood } from "../mood/mood-machine";
import { MoodLayers, originFrom, type MoodOrigin } from "../mood/MoodLayers";
import { MoodScene } from "../mood/MoodPicker";
import "./home.css";

/** What the page says once a letter is picked. The pitch is the same; only the voice changes. */
const REVEAL: Record<Mood, { title: string; whisper: string }> = {
  wish: {
    title: "A wish, sealed with love",
    whisper: "Every letter ends with the words you meant.",
  },
  dread: {
    title: "Some letters should stay sealed",
    whisper: "Don’t open it alone.",
  },
};

const PITCH =
  "Turn a birthday, an anniversary or any celebration into a sealed letter. It opens like a kind greeting, cuts to a quick jumpscare, then ends with the message you really meant. No account needed.";

/** Split a line into words so each one can arrive on its own beat. */
function Words({ text }: { text: string }) {
  return (
    <>
      {text.split(" ").map((word, i) => (
        <span key={i} className="home-word" style={{ ["--i" as string]: i }}>
          {word}{" "}
        </span>
      ))}
    </>
  );
}

/**
 * The home page: a host offers two letters, Wish and Dread. The letter you pick spreads its look
 * over the whole page, then the page tells you what Wish & Dread does in that voice.
 */
export function HomeChoice({ demo }: { demo: boolean }) {
  const [state, dispatch] = useReducer(moodReducer, undefined, () => initialMoodState(false));
  const [origin, setOrigin] = useState<MoodOrigin>({ x: 0, y: 0, r: 0 });
  const heading = useRef<HTMLHeadingElement>(null);
  const revealHeading = useRef<HTMLHeadingElement>(null);
  const { phase, mood } = state;

  // Reduced motion: the new look shows at once, with no wash and no staged effects.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      if (mq.matches) dispatch({ type: "SET_INSTANT" });
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // Move focus with the content, so keyboard users land on what just appeared.
  // The phase runs choose -> spreading -> chosen, so compare against the previous phase.
  const lastPhase = useRef(phase);
  useEffect(() => {
    const prev = lastPhase.current;
    if (phase === "chosen" && prev !== "chosen") revealHeading.current?.focus({ preventScroll: true });
    if (phase === "choose" && prev !== "choose") heading.current?.focus({ preventScroll: true });
    lastPhase.current = phase;
  }, [phase]);

  const onSpreadDone = useCallback(() => dispatch({ type: "SPREAD_DONE" }), []);
  const pick = (e: React.MouseEvent<HTMLButtonElement>, next: Mood) => {
    setOrigin(originFrom(e.currentTarget));
    dispatch({ type: "PICK", mood: next });
  };

  const chosen = phase === "chosen";
  const shownMood = phase === "choose" ? undefined : (mood ?? undefined);
  const reveal = mood ? REVEAL[mood] : null;

  return (
    <div className="home" data-phase={phase} data-mood={shownMood} data-testid="home">
      <MoodLayers phase={phase} mood={mood} origin={origin} onSpreadDone={onSpreadDone} />
      {/* Dread only: one slow dip of the light, then the dark closes in from the edges. */}
      <div className="home-dim" aria-hidden="true" />
      <div className="home-vignette" aria-hidden="true" />

      <div className="shell">
        <TopBar minimal={!chosen} />
        <main id="main" className="home-main">
          {/* One page title that stays put while the two sections swap. */}
          <h1 className="visually-hidden">Wish &amp; Dread</h1>
          <p className="visually-hidden" role="status" data-testid="mood-announce">
            {mood && phase !== "choose" ? MOOD_COPY[mood].announce : ""}
          </p>

          <section className="home-choose mood-picker" inert={phase !== "choose"} aria-labelledby="home-q" data-testid="home-choose">
            <h2 id="home-q" ref={heading} tabIndex={-1} className="mood-heading">
              Choose a letter
            </h2>
            <p className="mood-sub">A little wish. A little terror. Pick the letter you would send.</p>
            <MoodScene onPick={pick} />
          </section>

          <section className="home-reveal" inert={!chosen} data-on={chosen ? "true" : "false"} aria-labelledby="home-reveal-title" data-testid="home-reveal">
            {reveal && chosen && (
              <>
                <h2 id="home-reveal-title" ref={revealHeading} tabIndex={-1} className="home-title" data-testid="home-title">
                  <Words text={reveal.title} />
                </h2>
                <p className="home-whisper" data-testid="home-whisper">
                  {reveal.whisper}
                </p>
                <p className="home-pitch">{PITCH}</p>
                <div className="cta-row home-actions">
                  <Link className="btn btn-primary home-cta" href="/create" data-testid="home-create">
                    Create a card
                  </Link>
                  {demo && (
                    <Link className="btn btn-ghost" href="/demo" data-testid="home-demo">
                      Open the judge demo
                    </Link>
                  )}
                  <button type="button" className="btn btn-ghost" onClick={() => dispatch({ type: "RESET" })} data-testid="home-reset">
                    Choose again
                  </button>
                </div>
              </>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
