/**
 * Cinematic backdrop state machine (design.md, Cinematic Backdrop; Requirement 29).
 * Pure and DOM-free, like `player-machine.ts`, so every rule is unit tested.
 *
 *   intro --EXPLORE--> introPlaying --INTRO_DONE--> held --PLAY_OUTRO--> outroPlaying --OUTRO_DONE--> ended
 *   any --HOLD--> held
 */
import { BACKDROP } from "@/lib/config";

export type BackdropPhase = "intro" | "introPlaying" | "held" | "outroPlaying" | "ended";

export interface BackdropState {
  phase: BackdropPhase;
  /** Reduced motion or the test flag: nothing plays, content shows at once (29.11). */
  instant: boolean;
  /** The video could not load or play: stills stand in and nothing waits for it (29.7). */
  failed: boolean;
}

export type BackdropEvent =
  | { type: "EXPLORE" }
  | { type: "INTRO_DONE" }
  | { type: "PLAY_OUTRO" }
  | { type: "OUTRO_DONE" }
  | { type: "HOLD" }
  | { type: "LOAD_ERROR" }
  | { type: "SET_INSTANT" };

/** `/` starts at the gate (29.1). Every other route starts on the held frame (29.3). */
export function initialBackdropState(pathname: string, instant: boolean): BackdropState {
  return { phase: instant || pathname !== "/" ? "held" : "intro", instant, failed: false };
}

export function backdropReducer(state: BackdropState, event: BackdropEvent): BackdropState {
  switch (event.type) {
    case "EXPLORE":
      if (state.phase !== "intro") return state;
      return { ...state, phase: state.instant || state.failed ? "held" : "introPlaying" };
    case "INTRO_DONE":
      return state.phase === "introPlaying" ? { ...state, phase: "held" } : state;
    case "PLAY_OUTRO":
      // Only a held frame can start the outro. Instant mode never plays it (29.11).
      if (state.phase !== "held" || state.instant) return state;
      return { ...state, phase: state.failed ? "ended" : "outroPlaying" };
    case "OUTRO_DONE":
      return state.phase === "outroPlaying" ? { ...state, phase: "ended" } : state;
    case "HOLD":
      return state.phase === "held" ? state : { ...state, phase: "held" };
    case "LOAD_ERROR":
      if (state.phase === "introPlaying") return { ...state, failed: true, phase: "held" };
      if (state.phase === "outroPlaying") return { ...state, failed: true, phase: "ended" };
      return state.failed ? state : { ...state, failed: true };
    case "SET_INSTANT":
      return { ...state, instant: true, phase: state.phase === "ended" ? "ended" : "held" };
    default:
      return state;
  }
}

/** The Backdrop is shown only on these routes, never on `/c/[token]` (29.3, 29.4). */
export function showsBackdrop(pathname: string): boolean {
  return (BACKDROP.routes as readonly string[]).includes(pathname);
}

/** Which still image stands in for the video in a phase. */
export function stillFor(phase: BackdropPhase): keyof typeof BACKDROP.stills {
  if (phase === "intro") return "start";
  if (phase === "ended") return "end";
  return "held";
}

/** The share section waits only while the outro is playing (29.5, 29.7). */
export function shareVisible(phase: BackdropPhase): boolean {
  return phase !== "outroPlaying";
}

/** The landing page content (title, buttons) shows once the intro is over (29.2). */
export function landingRevealed(phase: BackdropPhase): boolean {
  return phase !== "intro" && phase !== "introPlaying";
}

/** What a navigation to `pathname` does to the phase. Returns true when the phase must reset. */
export function shouldHoldOnNavigate(phase: BackdropPhase, pathname: string): boolean {
  if ((phase === "intro" || phase === "introPlaying") && pathname !== "/") return true;
  if ((phase === "outroPlaying" || phase === "ended") && pathname !== "/create") return true;
  return false;
}
