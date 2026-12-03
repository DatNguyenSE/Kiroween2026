"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { SpiritBoard, type SpiritResult } from "@/components/player/spirit/SpiritBoard";
import { createSfx } from "@/components/player/sfx";
import { usePrefersReducedMotion } from "@/components/player/useFrame";

/** Stand-in for the box light the Player will drive (BOX.startLight and BOX.missLight in the contract). */
const LIGHT = [0.55, 0.35, 0.15, 0.03];

interface Props {
  word: string;
  clue: string;
  forceReduced: boolean;
  initialVariant: "table" | "lid";
  lives: number;
  /** Lid panel width / height. */
  aspect: number;
  /** "after-demon": the demon spells the word reversed, then the recipient enters it unjudged. */
  entry: "free" | "after-demon" | "spell";
}

/**
 * The board in a full-height stage, or (lid) in a panel shaped like the gift box lid, with the result and
 * the misses under the toolbar, and a Reset that remounts the board.
 */
export function SpiritReview({ word, clue, forceReduced, initialVariant, lives, aspect, entry }: Props) {
  const prefers = usePrefersReducedMotion();
  const reduced = forceReduced || prefers;
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<SpiritResult | null>(null);
  const [misses, setMisses] = useState(0);
  const [variant, setVariant] = useState(initialVariant);
  const [sound, setSound] = useState(false);
  const sfx = useMemo(() => createSfx(), []);
  const afterDemon = entry === "after-demon";
  const unjudged = afterDemon || entry === "spell";
  const [enteredValue, setEnteredValue] = useState<string | null>(null);
  const reset = () => {
    setEnteredValue(null);
    setResult(null);
    setMisses(0);
    setRound((n) => n + 1);
  };

  const board = (
    <SpiritBoard
      key={`${variant}-${round}`}
      word={word}
      clue={clue}
      reduced={reduced}
      lives={lives}
      variant={variant}
      sfx={(name) => sfx.play(name as Parameters<typeof sfx.play>[0])}
      onMiss={setMisses}
      onResult={setResult}
      entry={entry}
      demonWord={afterDemon ? word : undefined}
      onEntered={setEnteredValue}
    />
  );
  const light = LIGHT[Math.min(LIGHT.length - 1, misses)];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100dvh", background: "#04050b" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "center", padding: "6px 8px", minHeight: 56 }}>
        <button type="button" className="btn btn-ghost btn-small" data-testid={afterDemon ? "spirit-replay" : "spirit-reset"} onClick={reset}>
          {afterDemon ? "Replay" : "Reset"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          data-testid="spirit-variant"
          aria-pressed={variant === "lid"}
          onClick={() => {
            setVariant((v) => (v === "lid" ? "table" : "lid"));
            reset();
          }}
        >
          {variant === "lid" ? "Lid: on" : "Lid: off"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          aria-pressed={sound}
          onClick={() => {
            sfx.unlock();
            setSound(true);
          }}
        >
          {sound ? "Sound on" : "Turn sound on"}
        </button>
        {!unjudged && (
          <p data-testid="spirit-misses" style={{ margin: 0, color: "#f2e2c6", minWidth: 96, textAlign: "center" }}>
            Misses {misses} of {lives}
          </p>
        )}
        <p data-testid="spirit-result" role="status" style={{ margin: 0, color: "#f2e2c6", minWidth: 120, textAlign: "center" }}>
          {unjudged
            ? enteredValue
              ? `Entered: ${enteredValue} (${enteredValue === word.toUpperCase() ? "right" : "wrong"})`
              : afterDemon
                ? "Watch the demon, then enter the word."
                : "Spell the word."
            : result
              ? `Result: ${result}`
              : "Spell the word."}
        </p>
      </div>
      <main id="main" style={{ flex: 1, minHeight: 0, display: "grid", placeItems: "center", ["--box-light" as string]: light, transition: "background 0.9s" } as CSSProperties}>
        {variant === "lid" ? (
          // A stand-in for the box lid around the engraved panel: dark lacquered wood and a beveled rim.
          <div
            data-testid="lid-panel"
            style={{
              width: `min(calc(100vw - 16px), calc((100dvh - 84px) * ${aspect}))`,
              aspectRatio: String(aspect),
              padding: 10,
              borderRadius: 14,
              background: "linear-gradient(160deg, #2b160b, #160a05 55%, #0c0503)",
              boxShadow: "0 30px 60px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,210,160,0.14), inset 0 -2px 6px rgba(0,0,0,0.8)",
            }}
          >
            <div style={{ width: "100%", height: "100%" }}>{board}</div>
          </div>
        ) : entry === "spell" ? (
          // The carton room behind it, as in the Player: the board lies on the front two thirds of that table.
          <div
            data-testid="spirit-room"
            style={{ position: "relative", width: "100%", height: "100%", background: "url(/photo/carton/table-wide.webp) center / cover no-repeat" }}
          >
            <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "66%" }}>{board}</div>
          </div>
        ) : (
          <div style={{ width: "100%", height: "100%" }}>{board}</div>
        )}
      </main>
    </div>
  );
}
