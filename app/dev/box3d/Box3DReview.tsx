"use client";

import { useEffect, useRef, useState } from "react";
import { Table } from "@/components/player/box3d/Table";
import { WoodBox, preloadWoodBox } from "@/components/player/box3d/WoodBox";
import type { WoodStage, WoodTheme } from "@/components/player/box3d/assets";
import { createSfx, isSfxName, type Sfx } from "@/components/player/sfx";
import { BOX } from "@/lib/config";

const THEMES: WoodTheme[] = ["christmas", "halloween", "congrats"];
const STAGES: WoodStage[] = ["closed", "locked", "opening", "open", "lettered", "burst"];
const SAMPLE_TEXT: Record<WoodTheme, string> = {
  christmas: "Merry Christmas, Mia! I hope this year brings you warm nights and good company.",
  halloween: "Happy Halloween, Mia! Save me the best of your candy this year.",
  congrats: "Congratulations, Mia! You worked so hard for this, and it shows.",
};

interface Props {
  theme: WoodTheme;
  mood: "wish" | "dread";
  stage?: string;
  light: number | null;
  ui: boolean;
  reduced: boolean;
}

/** Review harness for WoodBox on the Table: theme, mood, stage and light controls. */
export function Box3DReview(props: Props) {
  const [theme, setTheme] = useState<WoodTheme>(props.theme);
  const [mood, setMood] = useState(props.mood);
  const [stage, setStage] = useState<WoodStage>(STAGES.find((s) => s === props.stage) ?? "closed");
  const [lightOverride, setLightOverride] = useState<number | null>(props.light);
  const sfxRef = useRef<Sfx | null>(null);
  useEffect(() => {
    sfxRef.current = createSfx();
    void preloadWoodBox(theme);
    return () => sfxRef.current?.close();
  }, [theme]);
  const play = (name: string) => {
    if (isSfxName(name)) sfxRef.current?.play(name);
  };
  const go = (s: WoodStage) => {
    sfxRef.current?.unlock();
    setStage(s);
  };
  const auto = stage === "opening" || stage === "open" ? BOX.openLight : stage === "burst" ? BOX.missLight[2] : stage === "locked" || stage === "lettered" ? 0.4 : BOX.startLight;
  const light = lightOverride ?? auto;
  return (
    <div style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", background: "#050407" }}>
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
          <label style={{ display: "flex", alignItems: "center", gap: 6, color: "#eee" }}>
            light
            <input type="range" min={0} max={1} step={0.01} value={light} onChange={(e) => setLightOverride(Number(e.target.value))} />
          </label>
        </nav>
      )}
      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        <Table light={light} reduced={props.reduced}>
          <WoodBox
            key={theme}
            theme={theme}
            mood={mood}
            stage={stage}
            light={light}
            recipientName="Mia"
            senderName="Alex"
            cardText={SAMPLE_TEXT[theme]}
            reduced={props.reduced}
            sfx={play}
            onOpenRequest={() => go(mood === "wish" ? "opening" : "locked")}
            onOpened={() => setStage((s) => (s === "opening" ? "open" : s))}
          />
        </Table>
      </div>
    </div>
  );
}
