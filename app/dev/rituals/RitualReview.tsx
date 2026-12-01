"use client";

import { useState } from "react";
import { Ritual } from "@/components/player/rituals";
import { createSfx, type Sfx } from "@/components/player/sfx";
import { usePrefersReducedMotion } from "@/components/player/useFrame";
import type { Mood } from "@/lib/cards/types";
import type { RitualKind } from "@/lib/rituals";

const KINDS: RitualKind[] = ["unwrap", "knock", "popper"];
const MOODS: Mood[] = ["wish", "dread"];

/** One Ritual on its own inside a stage like the Player's, for quick visual review. */
export function RitualReview({ initialKind, initialMood }: { initialKind: RitualKind; initialMood: Mood }) {
  const [kind, setKind] = useState<RitualKind>(initialKind);
  const [mood, setMood] = useState<Mood>(initialMood);
  const [run, setRun] = useState(0);
  const [done, setDone] = useState(false);
  const [sfx, setSfx] = useState<Sfx | null>(null);
  const reduced = usePrefersReducedMotion();
  const fx = () => {
    if (sfx) return sfx;
    const s = createSfx();
    s.unlock();
    setSfx(s);
    return s;
  };
  return (
    <div className="shell" onPointerDownCapture={() => fx()} onKeyDownCapture={() => fx()}>
      <nav aria-label="Review rituals" style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", padding: "8px 0" }}>
        {KINDS.flatMap((k) =>
          MOODS.map((m) => (
            <button
              key={`${k}-${m}`}
              type="button"
              className="btn btn-ghost btn-small"
              aria-pressed={k === kind && m === mood}
              onClick={() => {
                setKind(k);
                setMood(m);
                setDone(false);
                setRun((r) => r + 1);
              }}
            >
              {k} {m}
            </button>
          )),
        )}
      </nav>
      <main id="main" className="player" data-testid="ritual-review" data-done={done || undefined}>
        <div className="stage stage-card" style={{ background: "linear-gradient(#f6ecd8, #e9dcc0)" }}>
          {!done && <Ritual key={`${kind}-${mood}-${run}`} kind={kind} mood={mood} reduced={reduced} sfx={(n) => sfx?.play(n)} onDone={() => setDone(true)} />}
          {done && (
            <p style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", margin: 0 }} data-testid="ritual-review-done">
              {mood === "wish" ? "The final card shows now." : "The scare starts now."}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
