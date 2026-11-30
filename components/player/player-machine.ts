/**
 * Shared player state machine (design.md, Player State Machine). Pure and
 * DOM-free so the preview, recipient view and judge demo run the same rules.
 *
 * Dread cards: sealed -> greeting -> (transition) -> jumpscare -> final.
 * Wish cards have no jumpscare: sealed -> greeting -> final (Requirement 32.3).
 * The recipient never picks the mood (32.2).
 */
export type Scene = "sealed" | "greeting" | "jumpscare" | "final" | "error";

export interface PlayerState {
  scene: Scene;
  /** False for Wish cards: the greeting is the last clip. */
  hasScare: boolean;
  /** True during the mood-change overlay on the greeting's tail. */
  transitioning: boolean;
  soundOn: boolean;
  /** Scene to resume when the viewer chooses Continue after an error. */
  resumeScene: "greeting" | "jumpscare" | null;
  errorKind: "media" | "blocked" | null;
  /** Increments on every fresh open so media elements restart from 0. */
  run: number;
}

export type PlayerEvent =
  | { type: "OPEN" }
  | { type: "OPEN_AT_SCARE" }
  | { type: "TRANSITION_START" }
  | { type: "GREETING_ENDED" }
  | { type: "SCARE_ENDED" }
  | { type: "SKIP" }
  | { type: "MEDIA_ERROR" }
  | { type: "PLAY_BLOCKED" }
  | { type: "CONTINUE" }
  | { type: "READ_MESSAGE" }
  | { type: "SOUND_ON" }
  | { type: "MUTE" }
  | { type: "RESET" };

export const playerStateFor = (hasScare: boolean): PlayerState => ({
  scene: "sealed",
  hasScare,
  transitioning: false,
  soundOn: false,
  resumeScene: null,
  errorKind: null,
  run: 0,
});

/** A Dread card's starting state. */
export const initialPlayerState: PlayerState = playerStateFor(true);

export function playerReducer(state: PlayerState, event: PlayerEvent): PlayerState {
  switch (event.type) {
    case "OPEN":
      return state.scene === "sealed" ? { ...state, scene: "greeting", transitioning: false, run: state.run + 1 } : state;
    case "OPEN_AT_SCARE":
      // Jumpscare preview in the creator: same player, starting at the cut.
      return state.scene === "sealed" && state.hasScare ? { ...state, scene: "jumpscare", transitioning: false, run: state.run + 1 } : state;
    case "TRANSITION_START":
      return state.scene === "greeting" && state.hasScare ? { ...state, transitioning: true } : state;
    case "GREETING_ENDED":
      if (state.scene !== "greeting") return state;
      return { ...state, scene: state.hasScare ? "jumpscare" : "final", transitioning: false };
    case "SCARE_ENDED":
      return state.scene === "jumpscare" ? { ...state, scene: "final" } : state;
    case "SKIP":
      return state.scene === "greeting" || state.scene === "jumpscare" || state.scene === "error"
        ? { ...state, scene: "final", transitioning: false, resumeScene: null, errorKind: null }
        : state;
    case "MEDIA_ERROR":
    case "PLAY_BLOCKED":
      return state.scene === "greeting" || state.scene === "jumpscare"
        ? { ...state, scene: "error", resumeScene: state.scene, errorKind: event.type === "MEDIA_ERROR" ? "media" : "blocked" }
        : state;
    case "CONTINUE":
      if (state.scene !== "error") return state;
      // A media failure cannot be resumed; continuing moves past the broken clip.
      if (state.errorKind === "media") {
        const next = state.resumeScene === "greeting" && state.hasScare ? "jumpscare" : "final";
        return { ...state, scene: next, resumeScene: null, errorKind: null, transitioning: false };
      }
      return { ...state, scene: state.resumeScene ?? "final", resumeScene: null, errorKind: null };
    case "READ_MESSAGE":
      return state.scene === "error" ? { ...state, scene: "final", resumeScene: null, errorKind: null } : state;
    case "SOUND_ON":
      return { ...state, soundOn: true };
    case "MUTE":
      return { ...state, soundOn: false };
    case "RESET":
      return { ...playerStateFor(state.hasScare), run: state.run };
    default:
      return state;
  }
}

/** Whether a scene is allowed to play media. Nothing plays before Open Letter. */
export function scenePlaysMedia(scene: Scene): "greeting" | "jumpscare" | null {
  return scene === "greeting" || scene === "jumpscare" ? scene : null;
}
