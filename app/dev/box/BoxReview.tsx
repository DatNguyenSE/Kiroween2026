"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { GiftBox, type BoxStage, type BoxTheme } from "@/components/player/box/GiftBox";
import { createSfx, isSfxName, type Sfx } from "@/components/player/sfx";
import { BOX } from "@/lib/config";

const THEMES: BoxTheme[] = ["christmas", "halloween", "congrats"];
const STAGES: BoxStage[] = ["closed", "opening", "open", "locked", "board", "burst"];
const SAMPLE_TEXT: Record<BoxTheme, string> = {
  christmas: "Merry Christmas, Mia! I hope this year brings you warm nights and good company.",
  halloween: "Happy Halloween, Mia! Save me the best of your candy this year.",
  congrats: "Congratulations, Mia! You worked so hard for this, and it shows.",
};
const GHOST = "The box was never empty, Mia. It has been waiting for you all along.";

interface Props {
  theme: BoxTheme;
  mood: "wish" | "dread";
  stage?: string;
  misses: number;
  ui: boolean;
  reduced: boolean;
}

/** Review harness for GiftBox: stage, misses, theme and mood buttons, a stand-in board, and the Player's light. */
export function BoxReview(props: Props) {
  const [theme, setTheme] = useState<BoxTheme>(props.theme);
  const [mood, setMood] = useState(props.mood);
  const [stage, setStage] = useState<BoxStage>(STAGES.find((s) => s === props.stage) ?? "closed");
  const [misses, setMisses] = useState(Math.min(3, Math.max(0, props.misses)) as 0 | 1 | 2 | 3);
  const sfxRef = useRef<Sfx | null>(null);
  useEffect(() => {
    sfxRef.current = createSfx();
    return () => sfxRef.current?.close();
  }, []);

  const unlock = () => sfxRef.current?.unlock();
  const play = (name: string) => {
    if (isSfxName(name)) sfxRef.current?.play(name);
  };
  const light = stage === "opening" || stage === "open" ? BOX.openLight : misses > 0 ? BOX.missLight[misses - 1] : BOX.startLight;
  const go = (s: BoxStage) => {
    unlock();
    setStage(s);
  };

  return (
    <div
      style={
        {
          "--box-light": light,
          position: "fixed",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          background: "radial-gradient(ellipse at 50% 0%, #6b4a2a 0%, #2a2018 45%, #120d0a 100%)",
        } as CSSProperties
      }
    >
      {/* The Player's light: a black veil that thickens as --box-light falls. */}
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: "#000", opacity: 0.9 * (1 - light) - 0.1, transition: "opacity 0.9s ease", pointerEvents: "none" }} />
      {props.ui && (
        <nav aria-label="Box review" style={{ position: "relative", zIndex: 10, display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center", padding: 6 }}>
          {THEMES.map((t) => (
            <button key={t} type="button" className="btn btn-ghost btn-small" aria-pressed={t === theme} onClick={() => setTheme(t)}>
              {t}
            </button>
          ))}
          {(["wish", "dread"] as const).map((m) => (
            <button key={m} type="button" className="btn btn-ghost btn-small" aria-pressed={m === mood} onClick={() => setMood(m)}>
              {m}
            </button>
          ))}
          {STAGES.map((s) => (
            <button key={s} type="button" className="btn btn-ghost btn-small" aria-pressed={s === stage} data-testid={`dev-stage-${s}`} onClick={() => go(s)}>
              {s}
            </button>
          ))}
          {[0, 1, 2, 3].map((n) => (
            <button key={n} type="button" className="btn btn-ghost btn-small" aria-pressed={n === misses} data-testid={`dev-miss-${n}`} onClick={() => setMisses(n as 0 | 1 | 2 | 3)}>
              misses {n}
            </button>
          ))}
        </nav>
      )}
      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        <GiftBox
          theme={theme}
          mood={mood}
          stage={stage}
          misses={misses}
          recipientName="Mia"
          senderName="Alex"
          cardText={SAMPLE_TEXT[theme]}
          ghostText={GHOST}
          reduced={props.reduced}
          sfx={play}
          onOpenRequest={() => go(mood === "wish" ? "opening" : "locked")}
          onOpened={() => setStage((s) => (s === "locked" ? "board" : s === "opening" ? "open" : s))}
          board={
            <div style={{ position: "absolute", inset: "6%", display: "grid", placeItems: "center", background: "rgba(10, 6, 4, 0.78)", border: "1px solid rgba(255, 220, 180, 0.25)", borderRadius: 6, color: "#f2e2c8" }}>
              <div style={{ textAlign: "center" }}>
                <p style={{ margin: "0 0 8px" }}>Spirit board placeholder</p>
                <button type="button" className="btn btn-ghost btn-small" data-testid="dev-wrong" onClick={() => setMisses((m) => Math.min(3, m + 1) as 0 | 1 | 2 | 3)}>
                  Wrong letter
                </button>
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}
