"use client";

import { useEffect, useRef, useState } from "react";
import { ImpactOverlay, type ImpactKind } from "@/components/player/scare/ImpactOverlay";
import { createSfx, type Sfx, type SfxLoop, type SfxName } from "@/components/player/sfx";

const SOUNDS: SfxName[] = ["whisper", "heartbeat", "scrape", "candleout", "crawl", "slam", "scream", "knock"];

export function ScareReview({ recipientName, ghostText }: { recipientName: string; ghostText: string }) {
  const sfx = useRef<Sfx | null>(null);
  const loop = useRef<SfxLoop | null>(null);
  const [run, setRun] = useState<{ kind: ImpactKind; n: number } | null>(null);
  const [reduced, setReduced] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    sfx.current = createSfx();
    return () => sfx.current?.close();
  }, []);

  const audio = () => {
    sfx.current?.unlock();
    return sfx.current;
  };
  const play = (kind: ImpactKind) => {
    const s = audio();
    s?.play("slam");
    s?.play("scream");
    setNote("");
    setRun((r) => ({ kind, n: (r?.n ?? 0) + 1 }));
  };
  const toggleLoop = (name: SfxName) => {
    const s = audio();
    if (loop.current) {
      loop.current.stop(400);
      loop.current = null;
      return;
    }
    loop.current = s?.loop(name, 0.8) ?? null;
  };

  return (
    <main
      id="main"
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "#05070d url('/mood/scene/garden-dread.webp') center / cover no-repeat",
        color: "#eee",
      }}
    >
      <div style={{ display: "grid", gap: 12, justifyItems: "center", background: "rgba(0,0,0,0.55)", padding: 20, borderRadius: 12 }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>Scare review</h1>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
          <button type="button" className="btn" data-testid="scare-play-wrong" onClick={() => play("wrong")}>
            Play wrong
          </button>
          <button type="button" className="btn" data-testid="scare-play-easy" onClick={() => play("tooEasy")}>
            Play too easy
          </button>
          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} /> Reduced motion
          </label>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", maxWidth: 520 }}>
          {SOUNDS.map((n) => (
            <button key={n} type="button" className="btn btn-ghost btn-small" onClick={() => audio()?.play(n)}>
              {n}
            </button>
          ))}
          <button type="button" className="btn btn-ghost btn-small" onClick={() => toggleLoop("whisper")}>
            loop whisper
          </button>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => toggleLoop("heartbeat")}>
            loop heartbeat
          </button>
        </div>
        <p aria-live="polite" style={{ margin: 0 }}>{note}</p>
      </div>
      {run ? (
        <ImpactOverlay
          key={run.n}
          kind={run.kind}
          recipientName={recipientName}
          ghostText={ghostText}
          reduced={reduced}
          onTryAgain={() => {
            setRun(null);
            setNote("Try again pressed.");
          }}
          onRead={() => {
            setRun(null);
            setNote("Read the letter pressed.");
          }}
        />
      ) : null}
    </main>
  );
}
