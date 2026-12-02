"use client";

import { useEffect, useRef, useState } from "react";
import { HandScare, preloadHand } from "@/components/player/hand/HandScare";
import { createSfx, type Sfx, type SfxName } from "@/components/player/sfx";
import { usePrefersReducedMotion } from "@/components/player/useFrame";

type Kind = "wrong" | "tooEasy";

/** Dev-only stage for the Hand_Scare: play either kind at speed 1 or 1.4 and read the callback times. */
export function HandDev({ at = null }: { at?: number | null }) {
  const reduced = usePrefersReducedMotion();
  const [run, setRun] = useState<{ id: number; kind: Kind } | null>(null);
  const [fast, setFast] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const t0 = useRef(0);
  const sfx = useRef<Sfx | null>(null);

  useEffect(() => {
    void preloadHand();
    sfx.current = createSfx();
    return () => sfx.current?.close();
  }, []);

  const play = (kind: Kind) => {
    sfx.current?.unlock();
    t0.current = performance.now();
    setLog([`play ${kind} at speed ${fast ? 1.4 : 1}`]);
    setRun({ id: Date.now(), kind });
  };
  const note = (s: string) => setLog((l) => [...l, `${s} at ${Math.round(performance.now() - t0.current)} ms`]);

  return (
    <main id="main" style={{ minHeight: "100vh", display: "grid", placeItems: "center", gap: 16, padding: 24, background: "#0b0708", color: "#eee" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
        <button type="button" className="btn" data-testid="hand-play" onClick={() => play("wrong")}>
          Play wrong
        </button>
        <button type="button" className="btn" data-testid="hand-play-tooeasy" onClick={() => play("tooEasy")}>
          Play tooEasy
        </button>
        <button type="button" className="btn btn-ghost" aria-pressed={fast} data-testid="hand-speed" onClick={() => setFast((f) => !f)}>
          Speed 1.4
        </button>
      </div>
      <p aria-live="polite" style={{ fontSize: 16 }}>
        {reduced ? "Reduced motion is on: the still version plays." : "Sound plays if your device allows it."}
      </p>
      <ol data-testid="hand-log" style={{ fontSize: 16, minHeight: 120 }}>
        {log.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ol>
      {run && (
        <HandScare
          key={run.id}
          kind={run.kind}
          speed={fast ? 1.4 : 1}
          reduced={reduced}
          debugAtMs={at}
          sfx={(n) => {
            note(`sfx ${n}`);
            sfx.current?.play(n as SfxName);
          }}
          onImpact={() => note("onImpact")}
          onDone={() => {
            note("onDone");
            window.setTimeout(() => setRun((r) => (r?.id === run.id ? null : r)), 1500);
          }}
        />
      )}
    </main>
  );
}
