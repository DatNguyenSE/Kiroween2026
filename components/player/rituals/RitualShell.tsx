"use client";

/**
 * RitualShell: the steps, gestures, timers and accessibility shared by every Ritual (Requirement 41).
 * The occasion components (Unwrap, Knock, Popper) only draw the visuals, through `children`.
 *
 * API
 *
 *   <RitualShell
 *     mood reduced sfx onDone onStep RitualProps (./types.ts), passed through from the Player
 *     kind="popper"                  sets data-ritual and the `ritual-popper` class
 *     actionLabel="Pull the popper"  the main control, data-testid="ritual-action"
 *     againLabel="Pull it again"     Dread only: the second control, data-testid="ritual-again"
 *     hint="..."                     shown after RITUAL.hintAfterMs without action at step `wait`
 *     againHint="..."                the same at step `again`
 *     presses={RITUAL.knocks}        gestures needed (default 1)
 *     drag="down"                    optional drag on the main control: "down", "right" or null (default)
 *     sounds={{ gesture, reward, dud, dudOnly }}
 *     announce={{ progress, reward, dud }}
 *   >
 *     {({ step, count, drag, dragging }) => visuals}
 *   </RitualShell>
 *
 * Steps: `wait` until `presses` gestures are counted. Then Wish goes to `reward` (sounds.reward), and
 * onDone fires RITUAL.rewardMs later. Dread goes to `dud` (sounds.dud) and, RITUAL.fakeoutMs later, to
 * `again`: the second control appears and takes focus, and its click calls onDone synchronously, before
 * any state update or timer, so the Player can start the scare in the same user activation (iOS).
 * onStep, when given, receives the step on mount and after every change.
 *
 * Gestures: a click, a tap, Enter or Space on the main control counts as one gesture, and plays
 * sounds.gesture (the completing Dread gesture skips it when sounds.dudOnly is set: the popper fizzles
 * instead of popping). With `drag`, the control follows the pointer under pointer capture; it counts only
 * on pointerup past RITUAL.dragThresholdPx and springs back otherwise. The pointer click that follows a
 * drag is ignored, so a completed drag never counts twice. Keyboard clicks (`detail === 0`) always count.
 *
 * Mood: nothing rendered before the ritual completes depends on the mood. The visuals never receive it:
 * `reward` versus `dud` is the only mood signal they get, and it appears after the gesture.
 *
 * Visual hooks: the root carries `--ritual-drag` (0 to 1) and `--ritual-pull` (px along the drag axis),
 * plus the `ritual-dragging` class while the pointer holds the control and `ritual-reduced` for reduced
 * motion. Use them for CSS-driven visuals; animate back with a transition when not dragging. `data-input`
 * ("pointer" or "keyboard") records the last input inside the ritual: the spent control is hidden after a
 * pointer gesture, and stays dimmed with its focus ring after a keyboard one (focus itself never moves).
 */
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { RITUAL, SPIDER } from "@/lib/config";
import type { RitualKind } from "@/lib/rituals";
import type { SfxName } from "../sfx";
import type { RitualProps, RitualStep } from "./types";
import "./rituals.css";

/** Moves shorter than this are a tap, not a drag. Same slop as the landing spider. */
const TAP_SLOP_PX = SPIDER.clickSlopPx;

/** What the visuals get on every render. */
export interface RitualVisuals {
  step: RitualStep;
  /** Gestures counted so far (each knock). */
  count: number;
  /** Live drag progress: 0 at rest, 1 at RITUAL.dragThresholdPx. Back to 0 on release. */
  drag: number;
  /** True while the pointer holds the main control. */
  dragging: boolean;
}

export interface ShellProps extends RitualProps {
  kind: RitualKind;
  actionLabel: string;
  againLabel: string;
  hint: string;
  againHint: string;
  presses?: number;
  drag?: "down" | "right" | null;
  sounds: {
    /** Every gesture: each knock, the tear, the pull. */
    gesture: SfxName;
    /** Wish: with the gesture that completes the ritual. */
    reward: SfxName;
    /** Dread: with the gesture that completes the ritual. */
    dud: SfxName;
    /** Dread: the completing gesture plays only `dud`. Default false. */
    dudOnly?: boolean;
  };
  announce: {
    /** After each gesture that does not complete the ritual, e.g. "Knock 1 of 3." */
    progress?: (n: number, of: number) => string;
    reward: string;
    dud: string;
  };
  children: (s: RitualVisuals) => ReactNode;
}

/** Pointer state, mutated in place so the unmount cleanup can read the frame handle. */
interface PointerTrack {
  active: boolean;
  id: number;
  x: number;
  y: number;
  /** Farthest distance from the start in any direction. */
  moved: number;
  /** Distance along the drag axis, never negative. */
  along: number;
  frame: number | null;
}

/** Past the threshold the control resists, so a release clearly feels complete. */
function pullOffset(along: number): number {
  const th = RITUAL.dragThresholdPx;
  return along <= th ? along : Math.min(th * 1.4, th + (along - th) * 0.35);
}

export function RitualShell({
  kind,
  mood,
  reduced,
  sfx,
  onDone,
  onStep,
  actionLabel,
  againLabel,
  hint,
  againHint,
  presses = 1,
  drag: dragAxis = null,
  sounds,
  announce,
  children,
}: ShellProps) {
  const [step, setStep] = useState<RitualStep>("wait");
  const [count, setCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [hintOn, setHintOn] = useState(false);
  /** Bumps on every action, restarting the hint timer. */
  const [idle, setIdle] = useState(0);
  const [message, setMessage] = useState("");
  /** The last input type, so CSS can hide the spent control from pointer users and dim it for keyboard users. */
  const [input, setInput] = useState<"pointer" | "keyboard" | null>(null);

  // Handlers read these, so two gestures in one frame cannot both complete the ritual.
  const stepRef = useRef<RitualStep>("wait");
  const countRef = useRef(0);
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  const onStepRef = useRef(onStep);
  const suppressClick = useRef(false);
  const pointer = useRef<PointerTrack>({ active: false, id: -1, x: 0, y: 0, moved: 0, along: 0, frame: null });
  const actionRef = useRef<HTMLButtonElement>(null);
  const againRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    onDoneRef.current = onDone;
    onStepRef.current = onStep;
  });

  // Report every step, including the first, so the Player can follow the fake-out.
  useEffect(() => {
    onStepRef.current?.(step);
  }, [step]);

  // The main control takes focus on mount; nothing else is focusable inside the ritual.
  useEffect(() => {
    actionRef.current?.focus({ preventScroll: true });
    const p = pointer.current;
    return () => {
      if (p.frame !== null) cancelAnimationFrame(p.frame);
    };
  }, []);

  useEffect(() => {
    if (step === "again") againRef.current?.focus({ preventScroll: true });
  }, [step]);

  // The hint appears after a quiet spell at `wait` and `again`.
  useEffect(() => {
    if (step !== "wait" && step !== "again") return;
    const t = window.setTimeout(() => setHintOn(true), RITUAL.hintAfterMs);
    return () => window.clearTimeout(t);
  }, [step, idle]);

  // Wish: the reward plays out, then the ending. Dread: the fake-out, then the second control.
  useEffect(() => {
    if (step === "reward") {
      const t = window.setTimeout(() => {
        if (doneRef.current) return;
        doneRef.current = true;
        onDoneRef.current();
      }, RITUAL.rewardMs);
      return () => window.clearTimeout(t);
    }
    if (step === "dud") {
      const t = window.setTimeout(() => {
        stepRef.current = "again";
        setStep("again");
      }, RITUAL.fakeoutMs);
      return () => window.clearTimeout(t);
    }
  }, [step]);

  const poke = () => {
    setHintOn(false);
    setIdle((n) => n + 1);
  };

  const gesture = () => {
    if (stepRef.current !== "wait") return;
    const n = countRef.current + 1;
    countRef.current = n;
    setCount(n);
    if (n < presses) {
      sfx?.(sounds.gesture);
      setMessage(announce.progress?.(n, presses) ?? "");
      poke();
      return;
    }
    setHintOn(false);
    const next: RitualStep = mood === "wish" ? "reward" : "dud";
    if (next === "reward" || !sounds.dudOnly) sfx?.(sounds.gesture);
    sfx?.(next === "reward" ? sounds.reward : sounds.dud);
    setMessage(next === "reward" ? announce.reward : announce.dud);
    stepRef.current = next;
    setStep(next);
  };

  const onActionClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    // The pointer click after a drag belongs to that drag, which already counted or sprang back.
    if (e.detail !== 0 && suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    gesture();
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!dragAxis || stepRef.current !== "wait") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Capture is a nicety; the drag still works while the pointer stays on the control.
    }
    Object.assign(pointer.current, { active: true, id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, along: 0 });
    suppressClick.current = false;
    setDragging(true);
    poke();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const p = pointer.current;
    if (!p.active || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.moved = Math.max(p.moved, Math.hypot(dx, dy));
    p.along = Math.max(0, dragAxis === "down" ? dy : dx);
    // One render per frame at most.
    if (p.frame === null) {
      p.frame = requestAnimationFrame(() => {
        p.frame = null;
        setOffset(pullOffset(p.along));
      });
    }
  };

  const endDrag = (e: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const p = pointer.current;
    if (!p.active || e.pointerId !== p.id) return;
    p.active = false;
    if (p.frame !== null) cancelAnimationFrame(p.frame);
    p.frame = null;
    setDragging(false);
    // Springs back through the CSS transition; a completed drag hands over to the step visuals.
    setOffset(0);
    if (p.moved >= TAP_SLOP_PX) suppressClick.current = true;
    if (!cancelled && p.along >= RITUAL.dragThresholdPx) gesture();
    else if (p.moved >= TAP_SLOP_PX) poke();
  };

  const onAgain = () => {
    if (stepRef.current !== "again" || doneRef.current) return;
    doneRef.current = true;
    // Synchronous, first: the Player starts the scare inside this click (iOS user activation).
    onDone();
  };

  const progress = dragAxis ? Math.min(1, offset / RITUAL.dragThresholdPx) : 0;
  const waiting = step === "wait" || step === "again";
  const className = ["ritual", `ritual-${kind}`, dragAxis && `ritual-drag-${dragAxis}`, dragging && "ritual-dragging", reduced && "ritual-reduced"].filter(Boolean).join(" ");

  return (
    <div
      className={className}
      data-testid="ritual"
      data-ritual={kind}
      data-step={step}
      data-count={count}
      data-input={input ?? undefined}
      onPointerDownCapture={() => setInput("pointer")}
      onKeyDownCapture={() => setInput("keyboard")}
      style={{ ["--ritual-drag" as string]: progress.toFixed(3), ["--ritual-pull" as string]: `${offset}px` }}
    >
      <div className="ritual-visual" aria-hidden="true">
        {children({ step, count, drag: progress, dragging })}
      </div>
      <div className="ritual-controls">
        {step === "again" ? (
          <button ref={againRef} type="button" className="btn ritual-btn" data-testid="ritual-again" onClick={onAgain}>
            {againLabel}
          </button>
        ) : (
          <button
            ref={actionRef}
            type="button"
            className="btn ritual-btn ritual-action"
            data-testid="ritual-action"
            aria-disabled={step !== "wait" || undefined}
            onClick={onActionClick}
            onPointerDown={dragAxis ? onPointerDown : undefined}
            onPointerMove={dragAxis ? onPointerMove : undefined}
            onPointerUp={dragAxis ? (e) => endDrag(e, false) : undefined}
            onPointerCancel={dragAxis ? (e) => endDrag(e, true) : undefined}
            onLostPointerCapture={dragAxis ? (e) => endDrag(e, true) : undefined}
          >
            {actionLabel}
          </button>
        )}
        {hintOn && waiting && (
          <p className="ritual-hint" data-testid="ritual-hint">
            {step === "again" ? againHint : hint}
          </p>
        )}
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">
        {message}
      </p>
    </div>
  );
}
