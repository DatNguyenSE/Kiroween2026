"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { WaxSeal } from "../decor";
import { TopBar } from "../TopBar";
import { landingRevealed } from "./backdrop-machine";
import { useBackdrop } from "./BackdropProvider";
import { SoundToggle } from "./SoundToggle";

const PROCESS = ["Write", "Choose clips", "Style", "Seal & send"] as const;

/**
 * The landing page over the backdrop (Requirement 29.1, 29.2). It first shows the gate:
 * the project, its process and an Explore button over frame 0. Explore plays the video to
 * 2.15 s, then the familiar content appears. Under reduced motion, CSS hides the gate and
 * shows the content at once.
 */
export function LandingStage({ demo }: { demo: boolean }) {
  const { phase, explore, failed } = useBackdrop();
  const revealed = landingRevealed(phase);
  const contentRef = useRef<HTMLDivElement>(null);
  const wasPlaying = useRef(false);

  // After the intro, move focus to the content so keyboard users land in the right place.
  useEffect(() => {
    if (phase === "introPlaying") wasPlaying.current = true;
    if (phase === "held" && wasPlaying.current) {
      wasPlaying.current = false;
      contentRef.current?.focus({ preventScroll: true });
    }
  }, [phase]);

  return (
    <div className="shell">
      <TopBar minimal={!revealed} />
      <main id="main">
        <div className="landing" data-phase={phase} data-testid="landing">
          <section className="intro-stage" aria-labelledby="intro-title" inert={phase !== "intro"} data-testid="intro-stage">
            <p className="intro-kicker">A sealed letter with a secret</p>
            <h1 id="intro-title" className="logo" data-text="Wish & Dread">
              Wish <span className="amp">&amp;</span> Dread
            </h1>
            <p className="intro-tagline">A little wish. A little terror.</p>
            <p className="intro-copy">
              Turn a birthday, an anniversary or any celebration into a sealed letter. It opens like a kind greeting, something stirs in the dark, and then the words you
              really meant arrive.
            </p>
            <ol className="intro-steps" aria-label="How it works">
              {PROCESS.map((step, i) => (
                <li key={step}>
                  <span aria-hidden="true">{i + 1}</span> {step}
                </li>
              ))}
            </ol>
            <div className="intro-actions">
              <button type="button" className="btn btn-primary btn-explore" onClick={explore} data-testid="explore">
                Explore
              </button>
              {!failed && <SoundToggle />}
            </div>
            <p className="intro-note">Best with sound. You can mute it any time.</p>
          </section>

          <div className="landing-content" ref={contentRef} tabIndex={-1} inert={!revealed} data-testid="landing-content">
            <section className="hero glass">
              <div>
                <h1 className="logo" data-text="Wish & Dread">
                  Wish <span className="amp">&amp;</span> Dread
                </h1>
                <p className="tagline">A little wish. A little terror.</p>
                <p>
                  Turn a birthday, anniversary, graduation, job offer, or any celebration into a sealed letter. It opens as a sweet greeting, cuts to a quick stylized
                  jumpscare, then ends with the heartfelt message you wrote. No account needed.
                </p>
                <div className="cta-row">
                  <Link className="btn btn-primary" href="/create">
                    Create a card
                  </Link>
                  {demo && (
                    <Link className="btn btn-ghost" href="/demo">
                      Open the judge demo
                    </Link>
                  )}
                </div>
              </div>
              <div style={{ display: "grid", placeItems: "center" }}>
                <div className="envelope parchment" style={{ width: "min(80vw, 360px)" }}>
                  <div className="flap" />
                  <WaxSeal className="wax-seal" />
                </div>
              </div>
            </section>
            <ol className="steps" aria-label="How it works">
              <li className="glass">
                <strong>1. Write</strong>Pick the occasion, the opening line, and the sincere message.
              </li>
              <li className="glass">
                <strong>2. Choose clips</strong>Use the built-in pair or upload your own greeting and scare.
              </li>
              <li className="glass">
                <strong>3. Style</strong>Drag the text onto the video and pick a font and color.
              </li>
              <li className="glass">
                <strong>4. Seal &amp; send</strong>Copy the private link or email it. It lasts 7 days.
              </li>
            </ol>
          </div>
        </div>
      </main>
    </div>
  );
}
