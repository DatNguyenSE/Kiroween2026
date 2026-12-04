"use client";

import { useEffect, useRef, useState } from "react";
import { CartonScene, type CartonStage, type CartonTheme } from "@/components/player/carton/CartonScene";
import { createSfx, isSfxName, type Sfx } from "@/components/player/sfx";
import { BOX } from "@/lib/config";

const THEMES: CartonTheme[] = ["christmas", "halloween"];
const STAGES: CartonStage[] = ["closed", "jolt", "opening", "open", "back", "front", "head", "lettered", "letterDrop", "burst"];
const SAMPLE_TEXT: Record<CartonTheme, string> = {
  christmas: "Merry Christmas, Mia! I hope this year brings you warm nights and good company.",
  halloween: "Happy Halloween, Mia! Save me the best of your candy this year.",
};

/** What the Player does after each timed stage, so the review page plays the flows end to end. */
function next(stage: CartonStage, mood: "wish" | "dread"): CartonStage | null {
  if (stage === "opening") return "open";
  if (stage === "jolt") return "back";
  if (stage === "front") return mood === "dread" ? "lettered" : null;
  if (stage === "lettered") return "letterDrop";
  if (stage === "letterDrop") return "head";
  if (stage === "head") return "burst";
  return null;
}

function autoLight(stage: CartonStage, mood: "wish" | "dread") {
  if (stage === "closed") return BOX.startLight;
  if (mood === "wish") return BOX.openLight;
  if (stage === "head") return 0.2;
  if (stage === "burst") return BOX.missLight[2];
  return 0.32;
}

interface Props {
  theme: CartonTheme;
  mood: "wish" | "dread";
  stage?: string;
  light: number | null;
  ui: boolean;
  reduced: boolean;
  /** 1: follow onStageDone like the Player; 0: stay on the chosen stage. */
  auto: boolean;
}

/** Review harness for CartonScene: theme, mood, stage and light controls, and a placeholder board. */
export function CartonReview(props: Props) {
  const [theme, setTheme] = useState<CartonTheme>(props.theme);
  const [mood, setMood] = useState(props.mood);
  const [stage, setStage] = useState<CartonStage>(STAGES.find((s) => s === props.stage) ?? "closed");
  const [lightOverride, setLightOverride] = useState<number | null>(props.light);
  const sfxRef = useRef<Sfx | null>(null);
  useEffect(() => {
    sfxRef.current = createSfx();
    return () => sfxRef.current?.close();
  }, []);
  const play = (name: string) => {
    if (isSfxName(name)) sfxRef.current?.play(name);
  };
  const go = (s: CartonStage) => {
    sfxRef.current?.unlock();
    setStage(s);
  };
  const light = lightOverride ?? autoLight(stage, mood);

  return (
    <div style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", background: "#050407" }}>
      {props.ui && (
        <nav aria-label="Carton review" style={{ position: "relative", zIndex: 10, display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center", padding: 6 }}>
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
          <label style={{ display: "flex", alignItems: "center", gap: 6, color: "#eee" }}>
            light
            <input type="range" min={0} max={1} step={0.01} value={light} onChange={(e) => setLightOverride(Number(e.target.value))} />
          </label>
        </nav>
      )}
      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        <CartonScene
          theme={theme}
          mood={mood}
          stage={stage}
          light={light}
          recipientName="Mia"
          senderName="Alex"
          cardText={SAMPLE_TEXT[theme]}
          finalMessage="Thank you for being such a great friend. Here is to many more scary nights together."
          reduced={props.reduced}
          sfx={play}
          cardSfx={play}
          onOpenRequest={() => go(mood === "wish" ? "opening" : "jolt")}
          onStageDone={(s) => {
            const n = props.auto ? next(s, mood) : null;
            if (n) setStage(n);
          }}
          board={
            <div
              data-testid="dev-board"
              style={{
                width: "min(92%, 640px)",
                aspectRatio: "16 / 10",
                marginBottom: "4%",
                borderRadius: 10,
                background: "linear-gradient(170deg, #5a3b22, #2e1d10)",
                boxShadow: "0 30px 50px -20px #000",
                display: "grid",
                placeItems: "center",
                color: "#e8d6b4",
              }}
            >
              <button type="button" className="btn btn-ghost" onClick={() => go("front")}>
                Placeholder board: done
              </button>
            </div>
          }
        />
      </div>
    </div>
  );
}
