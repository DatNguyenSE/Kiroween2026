/**
 * Shared player state machine (design.md, Player State Machine). Pure and
 * DOM-free so the preview, recipient view and judge demo run the same rules.
 *
 * Video cards, Dread: sealed -> greeting -> (transition) -> jumpscare -> final.
 * Video cards, Wish: sealed -> greeting -> final (Requirement 32.3).
 * Animated cards: sealed -> card -> final. The card itself runs the letter and, in Dread, the burn,
 * the scare and the dark letter (36.3), then reports CARD_ENDED.
 * The Open Letter tap turns sound on (39.1). The recipient never picks the mood (32.2).
 */
export type Scene = "sealed" | "greeting" | "jumpscare" | "card" | "final" | "error";
export type CardKind = "video" | "card";

export interface PlayerState {
  scene: Scene;
  kind: CardKind;
  /** False for Wish cards: the greeting is the last part. */
  hasScare: boolean;
  /** True during the mood-change overlay on the greeting's tail. */
  transitioning: boolean;
  soundOn: boolean;
  /** Animated cards: where the card starts. `scare` is the jumpscare preview. */
  cardFrom: "start" | "scare";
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
  | { type: "CARD_ENDED" }
  | { type: "SKIP" }
  | { type: "MEDIA_ERROR" }
  | { type: "PLAY_BLOCKED" }
  | { type: "CONTINUE" }
  | { type: "READ_MESSAGE" }
  | { type: "SOUND_ON" }
  | { type: "MUTE" }
  | { type: "RESET" };

export const playerStateFor = (hasScare: boolean, kind: CardKind = "video"): PlayerState => ({
  scene: "sealed",
  kind,
  hasScare,
  transitioning: false,
  soundOn: false,
  cardFrom: "start",
  resumeScene: null,
  errorKind: null,
  run: 0,
});

/** A Dread video card's starting state. */
export const initialPlayerState: PlayerState = playerStateFor(true);

const PLAYING: Scene[] = ["greeting", "jumpscare", "card"];

export function playerReducer(state: PlayerState, event: PlayerEvent): PlayerState {
  switch (event.type) {
    case "OPEN":
      if (state.scene !== "sealed") return state;
      return { ...state, scene: state.kind === "card" ? "card" : "greeting", cardFrom: "start", transitioning: false, soundOn: true, run: state.run + 1 };
    case "OPEN_AT_SCARE":
      // Jumpscare preview in the creator: same player, starting at the cut.
      if (state.scene !== "sealed" || !state.hasScare) return state;
      return state.kind === "card"
        ? { ...state, scene: "card", cardFrom: "scare", soundOn: true, run: state.run + 1 }
        : { ...state, scene: "jumpscare", transitioning: false, soundOn: true, run: state.run + 1 };
    case "TRANSITION_START":
      return state.scene === "greeting" && state.hasScare ? { ...state, transitioning: true } : state;
    case "GREETING_ENDED":
      if (state.scene !== "greeting") return state;
      return { ...state, scene: state.hasScare ? "jumpscare" : "final", transitioning: false };
    case "SCARE_ENDED":
      return state.scene === "jumpscare" ? { ...state, scene: "final" } : state;
    case "CARD_ENDED":
      return state.scene === "card" ? { ...state, scene: "final" } : state;
    case "SKIP":
      return PLAYING.includes(state.scene) || state.scene === "error"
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
      return { ...playerStateFor(state.hasScare, state.kind), run: state.run };
    default:
      return state;
  }
}

/** Whether a scene is allowed to play media. Nothing plays before Open Letter. */
export function scenePlaysMedia(scene: Scene): "greeting" | "jumpscare" | "card" | null {
  return scene === "greeting" || scene === "jumpscare" || scene === "card" ? scene : null;
}
