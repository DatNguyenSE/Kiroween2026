"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { BOX } from "@/lib/config";
import { LOOK, type WoodStage, type WoodTheme } from "./assets";
import "./box3d.css";

/**
 * The wooden box with the card on its lid (rituals contract, "Wooden box and the lying demon"). A three.js
 * scene (BoxCanvas) on a transparent canvas: put it inside <Table> so the box stands on the candlelit table and
 * its shadows fall on the table photo.
 *
 *   <WoodBox theme mood stage light recipientName senderName cardText reduced sfx onOpenRequest onOpened />
 *
 * Stages: closed (identical in both moods) -> Wish: opening/open (the card is laid aside, the lid swings open on
 * its hinges, warm light, the occasion surprise; onOpened after BOX.wishSurpriseMs) | Dread: locked (the lid
 * jolts against the hasp, sfx "lockclick", onOpened after BOX.lockedMs), lettered (the lid opens and the card
 * rises to face you with the opening text), burst (the lid is blown open and the box jolts).
 *
 * Root `data-testid="wood-box"` with data-stage, data-theme and data-render ("3d" once the scene shows, "2d" for
 * the fallback and the poster while it loads). The card text is real DOM (`box-card`), projected onto the 3D card
 * every frame, so it is crisp and readable at 360 px. Without WebGL, or if the scene fails, a 2D box built from
 * the same wood photographs keeps every testid. Reduced motion: no swinging; each change is a fade.
 */
export interface WoodBoxProps {
  theme: WoodTheme;
  mood: "wish" | "dread";
  stage: WoodStage;
  /** 0 dark to 1 bright (BOX.startLight, BOX.openLight, BOX.missLight). Scales the candles and the exposure. */
  light: number;
  recipientName: string;
  /** null: anonymous. */
  senderName: string | null;
  cardText: string;
  reduced: boolean;
  sfx: (name: string) => void;
  /** The "Open the box" button. */
  onOpenRequest: () => void;
  /** Wish: after the surprise. Dread: at the end of `locked`. */
  onOpened: () => void;
}

const BoxCanvas = dynamic(() => import("./BoxCanvas"), { ssr: false, loading: () => null });

let preloadPromise: Promise<void> | null = null;
/** Loads the three.js code and the textures (one theme, or all) so the box shows without a wait. Never rejects. */
export function preloadWoodBox(theme?: WoodTheme): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!preloadPromise || theme) {
    preloadPromise = import("./BoxCanvas")
      .then((m) => m.warmBox(theme))
      .catch(() => undefined);
  }
  return preloadPromise;
}

const noSubscribe = () => () => {};
let webglCache: boolean | null = null;
function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}
const webglSnapshot = () => (webglCache ??= hasWebGL());

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const CARD_W = 600;
const CARD_H = 406;

export function WoodBox({ theme, mood, stage, light, recipientName, senderName, cardText, reduced, sfx, onOpenRequest, onOpened }: WoodBoxProps) {
  const webgl = useSyncExternalStore(noSubscribe, webglSnapshot, () => true);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const render: "3d" | "2d" = webgl && !failed && ready ? "3d" : "2d";

  // Reduced motion: the scene fades out, jumps to the new stage, and fades back in.
  const [shownStage, setShownStage] = useState(stage);
  useEffect(() => {
    if (!reduced || shownStage === stage) return;
    const id = window.setTimeout(() => setShownStage(stage), 260);
    return () => window.clearTimeout(id);
  }, [reduced, stage, shownStage]);
  const scene = reduced ? shownStage : stage;
  const dipping = reduced && shownStage !== stage;

  const cb = useRef({ sfx, onOpened });
  useEffect(() => {
    cb.current = { sfx, onOpened };
  });
  const play = useCallback((n: string) => {
    try {
      cb.current.sfx(n);
    } catch {
      /* sound is optional */
    }
  }, []);

  // Timers and sounds follow `stage` (not the faded copy), so the Player's timing is the same in every mode.
  const isOpen = stage === "opening" || stage === "open";
  useEffect(() => {
    if (!isOpen) return;
    const ids = [
      window.setTimeout(() => play("lidlift"), 280),
      ...(mood === "wish" ? [window.setTimeout(() => play(theme === "congrats" ? "pop" : "chime"), 800)] : []),
      window.setTimeout(() => cb.current.onOpened(), BOX.wishSurpriseMs),
    ];
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [isOpen, mood, theme, play]);
  useEffect(() => {
    if (stage === "locked") {
      play("lockclick");
      const id = window.setTimeout(() => cb.current.onOpened(), BOX.lockedMs);
      return () => window.clearTimeout(id);
    }
    if (stage === "lettered") {
      const id = window.setTimeout(() => play("lidlift"), 250);
      return () => window.clearTimeout(id);
    }
  }, [stage, play]);

  // Fit the card text inside the card (at most 140 characters; the font shrinks for long texts).
  const rootRef = useRef<HTMLDivElement>(null);
  const cardEl = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const card = cardEl.current;
      const p = textRef.current;
      if (!card || !p) return;
      let fs = 31;
      p.style.setProperty("--fs", `${fs}px`);
      // Content height: the three lines, two 8 px gaps and 64 px of padding.
      const used = () => Array.from(card.children).reduce((a, c) => a + (c as HTMLElement).offsetHeight, 0) + 16 + 64;
      while (used() > CARD_H && fs > 18) {
        fs -= 1;
        p.style.setProperty("--fs", `${fs}px`);
      }
    };
    fit();
    let alive = true;
    document.fonts?.ready.then(() => alive && fit()).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [cardText, recipientName, senderName]);

  // In 2D, lay the card text over the 2D paper.
  const paperRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (render !== "2d") return;
    const place = () => {
      const root = rootRef.current;
      const paper = paperRef.current;
      const card = cardEl.current;
      if (!root || !paper || !card) return;
      const rr = root.getBoundingClientRect();
      const pr = paper.getBoundingClientRect();
      const s = paper.offsetWidth / CARD_W;
      const cx = pr.left + pr.width / 2 - rr.left;
      const cy = pr.top + pr.height / 2 - rr.top;
      card.style.transform = `translate(${cx}px, ${cy}px) rotate(-3deg) scale(${s}) translate(${-CARD_W / 2}px, ${-CARD_H / 2}px)`;
    };
    place();
    const ids = [window.setTimeout(place, 450), window.setTimeout(place, 950)];
    const ro = new ResizeObserver(place);
    if (rootRef.current) ro.observe(rootRef.current);
    return () => {
      ids.forEach((id) => window.clearTimeout(id));
      ro.disconnect();
    };
  }, [render, scene]);

  const onReady = useCallback(() => setReady(true), []);
  const onError = useCallback(() => setFailed(true), []);

  const name = recipientName.trim() || "you";
  const from = senderName ? `From ${senderName}` : "From someone who knows you";
  const look = LOOK[theme];
  const open2d = scene === "opening" || scene === "open" || scene === "lettered" || scene === "burst";

  return (
    <div
      ref={rootRef}
      className={`w3b w3b-${theme}${reduced ? " is-reduced" : ""}${dipping ? " is-dipping" : ""}`}
      data-testid="wood-box"
      data-stage={stage}
      data-theme={theme}
      data-render={render}
      style={{ "--light": Math.max(0, Math.min(1, light)) } as CSSProperties}
    >
      <p className="w3b-kicker">A personal greeting from Wish &amp; Dread</p>

      {/* The 2D box: the fallback without WebGL, and the poster while the 3D scene loads. */}
      <div className="w3b2" aria-hidden="true" data-stage={scene} data-open={open2d || undefined}>
        <div className="w3b2-box">
          <span className="w3b2-shadow" />
          <span className="w3b2-glow" />
          <span className="w3b2-front" style={{ backgroundImage: `url(${look.frontDiff})` }}>
            <span className="w3b2-seam" />
          </span>
          <span className="w3b2-lid" style={{ backgroundImage: `url(${look.lidDiff})` }} />
          <div ref={paperRef} className="w3b2-paper" />
        </div>
      </div>

      {webgl && !failed && (
        <div className="w3b-canvas" aria-hidden="true">
          <SceneBoundary onError={onError}>
            <BoxCanvas theme={theme} stage={scene} mood={mood} light={light} reduced={reduced} cardEl={cardEl} onReady={onReady} onError={onError} />
          </SceneBoundary>
        </div>
      )}

      <div ref={cardEl} className="w3b-card" data-testid="box-card">
        <p className="w3b-card-to">For {name}</p>
        <p ref={textRef} className="w3b-card-text">
          {cardText}
        </p>
        <p className="w3b-card-from">{from}</p>
      </div>

      {stage === "closed" && (
        <div className="w3b-actions">
          <button type="button" className="btn btn-primary w3b-open" onClick={onOpenRequest} autoFocus data-testid="open-box">
            Open the box
          </button>
          <p className="w3b-hint">A gift for you. Best with sound on.</p>
        </div>
      )}
    </div>
  );
}

export default WoodBox;
