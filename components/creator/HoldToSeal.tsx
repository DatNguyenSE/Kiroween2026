"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import type { Mood } from "@/lib/cards/types";
import { CREATOR } from "@/lib/config";
import "./haunted.css";

/**
 * Hold_To_Seal (Requirement 43.1 to 43.5): the Dread Creator's publish control.
 *
 * - Press and hold for CREATOR.holdToSealMs. A ring around the button fills from wax to blood, and the
 *   seal fires when it is full, while the pointer is still down.
 * - Let go early: the ring empties, nothing is published, and "Keep holding to seal" is announced.
 *   One more click within CREATOR.sealConfirmMs publishes, so holding is never required (22.3).
 * - Enter or Space (a click with `detail === 0`, like a screen reader's click) publishes at once.
 * - The accessible name stays "Seal & publish" in every state. Under reduced motion the ring still shows
 *   progress; nothing else moves.
 */

type Phase = "idle" | "holding" | "released" | "sealed";

interface Props {
  onSeal: () => void;
  busy: boolean;
  disabled: boolean;
}

const LABEL = "Seal & publish";
const HINT_IDLE = "Press and hold to seal.";
const HINT_RELEASED = "Keep holding to seal. Or click once more.";
/** How far the ring sits outside the button, in px. */
const GAP = 6;

export function HoldToSeal({ onSeal, busy, disabled }: Props) {
  const hintId = useId();
  const wrapRef = useRef<HTMLSpanElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [phase, setPhaseState] = useState<Phase>("idle");
  const phaseRef = useRef<Phase>("idle");
  const [size, setSize] = useState({ w: 0, h: 0 });
  const startedAt = useRef(0);
  const armedUntil = useRef(0);
  const armedAtDown = useRef(false);
  const timers = useRef<{ seal?: number; raf?: number; confirm?: number }>({});

  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };
  const setProgress = (p: number) => wrapRef.current?.style.setProperty("--p", p.toFixed(3));
  const stopHold = () => {
    window.clearTimeout(timers.current.seal);
    if (timers.current.raf) cancelAnimationFrame(timers.current.raf);
    timers.current.seal = undefined;
    timers.current.raf = undefined;
  };

  const seal = () => {
    stopHold();
    window.clearTimeout(timers.current.confirm);
    armedUntil.current = 0;
    setProgress(1);
    setPhase("sealed");
    onSeal();
  };

  // The ring follows the button's size ("Seal & publish" and "Sealing…" differ in width).
  useLayoutEffect(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const measure = () => setSize({ w: btn.offsetWidth, h: btn.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(btn);
    return () => ro.disconnect();
  }, []);

  // A seal that did not lead to a card (a field needs attention, or the server said no) empties the ring again.
  useEffect(() => {
    if (phase !== "sealed" || busy) return;
    const reset = window.setTimeout(() => {
      setPhase("idle");
      setProgress(0);
    }, 700);
    return () => window.clearTimeout(reset);
  }, [phase, busy]);

  useEffect(() => {
    const t = timers.current;
    return () => {
      window.clearTimeout(t.seal);
      window.clearTimeout(t.confirm);
      if (t.raf) cancelAnimationFrame(t.raf);
    };
  }, []);

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || e.button !== 0 || phaseRef.current === "sealed") return;
    armedAtDown.current = performance.now() < armedUntil.current;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    window.clearTimeout(timers.current.confirm);
    startedAt.current = performance.now();
    setPhase("holding");
    const tick = () => {
      const p = Math.min(1, (performance.now() - startedAt.current) / CREATOR.holdToSealMs);
      setProgress(p);
      if (p < 1) timers.current.raf = requestAnimationFrame(tick);
    };
    tick();
    timers.current.seal = window.setTimeout(seal, CREATOR.holdToSealMs);
  };

  const release = () => {
    if (phaseRef.current !== "holding") return;
    // The second click inside the window seals, however short it is (43.3).
    if (armedAtDown.current || performance.now() - startedAt.current >= CREATOR.holdToSealMs) {
      seal();
      return;
    }
    stopHold();
    setPhase("released");
    setProgress(0);
    armedUntil.current = performance.now() + CREATOR.sealConfirmMs;
    timers.current.confirm = window.setTimeout(() => {
      if (phaseRef.current === "released") setPhase("idle");
    }, CREATOR.sealConfirmMs);
  };

  /** A cancelled pointer (the page scrolled, the touch was taken over) never seals. */
  const cancel = () => {
    if (phaseRef.current !== "holding") return;
    stopHold();
    setPhase("idle");
    setProgress(0);
  };

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    // Pointer clicks are handled on pointerdown and pointerup; this is Enter, Space or an assistive click.
    if (e.detail === 0 && !disabled && phaseRef.current !== "sealed") seal();
  };

  const W = size.w + GAP;
  const H = size.h + GAP;
  // A stadium: two straight runs and two half circles.
  const length = Math.max(0, 2 * (W - H) + Math.PI * H);
  const shown: Phase = busy ? "sealed" : phase;

  return (
    <span ref={wrapRef} className="hts" data-phase={shown} data-testid="hold-to-seal">
      <span className="hts-control">
        <button
          ref={btnRef}
          type="button"
          className="btn btn-primary hts-btn"
          aria-label={LABEL}
          aria-describedby={hintId}
          aria-busy={busy || undefined}
          disabled={disabled}
          onPointerDown={onPointerDown}
          onPointerUp={release}
          onPointerCancel={cancel}
          onClick={onClick}
          onContextMenu={(e) => e.preventDefault()}
          data-testid="publish"
        >
          <span className="hts-wax" aria-hidden="true" />
          <span>{busy ? "Sealing…" : LABEL}</span>
        </button>
        {size.w > 0 && (
          <svg
            className="hts-ring"
            aria-hidden="true"
            focusable="false"
            width={W + GAP}
            height={H + GAP}
            viewBox={`0 0 ${W + GAP} ${H + GAP}`}
            style={{ ["--len" as string]: `${length.toFixed(1)}px` }}
          >
            <rect className="hts-track" x={GAP / 2} y={GAP / 2} width={W} height={H} rx={H / 2} />
            <rect className="hts-fill hts-fill-wax" x={GAP / 2} y={GAP / 2} width={W} height={H} rx={H / 2} />
            <rect className="hts-fill hts-fill-blood" x={GAP / 2} y={GAP / 2} width={W} height={H} rx={H / 2} />
          </svg>
        )}
        <span className="hts-drips" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </span>
      <span id={hintId} className="hts-hint" aria-live="polite" data-testid="seal-hint">
        {phase === "released" ? HINT_RELEASED : HINT_IDLE}
      </span>
    </span>
  );
}

/**
 * The Dread voice for the Creator's own error messages (43.9). Each one still names the cause and the
 * next step in English (22.5). Wish keeps its wording (43.12). Only the Creator's client messages pass
 * through here; server messages are shown as the server wrote them.
 */
const DREAD_WORDS: Readonly<Record<string, string>> = {
  "Enter the recipient's name.": "Every scare needs a victim. Enter the recipient's name.",
  "Enter the opening text.": "The sweet words are missing. Enter the opening text.",
  "Enter the final message.": "Leave them something sincere. Enter the final message.",
  "The greeting clip is not ready yet.": "The greeting clip has not risen yet. Wait for it to finish, or choose the built-in clip.",
  "The jumpscare clip is not ready yet.": "The jumpscare is not ready to lunge. Wait for it to finish, or choose the built-in clip.",
  "Some fields need attention before you can publish.": "The wax will not set. Fix the marked fields, then seal again.",
  "Fill in the highlighted fields to continue.": "Something is missing from the ritual. Fill in the marked fields to continue.",
  "An upload is still processing. You can continue when it finishes.": "Your clip is still in the cauldron. You can continue when processing finishes.",
  "Publishing failed. Try again.": "The seal cracked and publishing failed. Hold to seal again.",
  "We could not reach the server. Check your connection and select Publish again. You will not get a duplicate card.":
    "The line went dead: we could not reach the server. Check your connection and seal again. You will not get a duplicate card.",
};
const DREAD_PATTERNS: readonly [RegExp, string][] = [
  [/^Your clips run ([\d.]+) seconds, ([\d.]+) seconds over the limit\.(?: Choose a shorter clip\.)?$/, "The scare drags on for $1 seconds, $2 seconds over the limit. Choose a shorter clip."],
  [/^([\d.]+) seconds over the limit\. Choose a shorter clip\.$/, "$1 seconds over the limit. Even a scare has to end: choose a shorter clip."],
];

export function hauntedVoice(mood: Mood): (plain: string) => string {
  if (mood !== "dread") return (plain) => plain;
  return (plain) => {
    const word = DREAD_WORDS[plain];
    if (word) return word;
    for (const [re, out] of DREAD_PATTERNS) if (re.test(plain)) return plain.replace(re, out);
    return plain;
  };
}
