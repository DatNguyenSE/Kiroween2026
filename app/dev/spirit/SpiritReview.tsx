"use client";

import { useMemo, useState } from "react";
import { SpiritBoard, type SpiritResult } from "@/components/player/spirit/SpiritBoard";
import { createSfx } from "@/components/player/sfx";
import { usePrefersReducedMotion } from "@/components/player/useFrame";

/** The board in a full-height stage, the result under it, and a Reset that remounts the board. */
export function SpiritReview({ word, clue, forceReduced }: { word: string; clue: string; forceReduced: boolean }) {
  const prefers = usePrefersReducedMotion();
  const reduced = forceReduced || prefers;
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<SpiritResult | null>(null);
  const [sound, setSound] = useState(false);
  const sfx = useMemo(() => createSfx(), []);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100dvh", background: "#04050b" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "center", padding: "6px 8px", minHeight: 56 }}>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          data-testid="spirit-reset"
          onClick={() => {
            setResult(null);
            setRound((n) => n + 1);
          }}
        >
          Reset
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
        <p data-testid="spirit-result" role="status" style={{ margin: 0, color: "#f2e2c6", minWidth: 120, textAlign: "center" }}>
          {result ? `Result: ${result}` : "Spell the word."}
        </p>
      </div>
      <main id="main" style={{ flex: 1, minHeight: 0 }}>
        <SpiritBoard
          key={round}
          word={word}
          clue={clue}
          reduced={reduced}
          sfx={(name) => sfx.play(name as Parameters<typeof sfx.play>[0])}
          onResult={setResult}
        />
      </main>
    </div>
  );
}
