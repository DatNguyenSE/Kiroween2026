import type { RitualKind } from "@/lib/rituals";

/**
 * Shared player state machine (design.md, Player State Machine). Pure and
 * DOM-free so the preview, recipient view and judge demo run the same rules.
 *
 * Video cards, Dread: sealed -> greeting -> (transition) -> jumpscare -> final.
 * Video cards, Wish: sealed -> greeting -> final (Requirement 32.3).
 * Animated cards: sealed -> card -> final. The card itself runs the letter and, in Dread, the burn,
 * the scare and the dark letter (36.3), then reports CARD_ENDED.
 *
 * With a Ritual (Requirement 41), the recipient acts between the greeting and the ending:
 * - Video, Dread: sealed -> greeting -> ritual -> jumpscare -> final. No transition overlay, so the
 *   ritual wait looks the same in both moods.
 * - Video, Wish: sealed -> greeting -> ritual -> final.
 * - Animated card, Dread: sealed -> card (letter) -> LETTER_ENDED -> ritual -> RITUAL_DONE -> card
 *   (cardFrom "afterRitual": bleed, scare, burn, dark letter) -> CARD_ENDED -> final.
 * - Animated card, Wish: sealed -> card (letter) -> ritual -> final.
 * The jumpscare preview (OPEN_AT_SCARE) skips the ritual.
 *
 * The Open Letter tap turns sound on (39.1). The recipient never picks the mood (32.2).
 */
export type Scene = "sealed" | "greeting" | "jumpscare" | "card" | "ritual" | "final" | "error";
export type CardKind = "video" | "card";

export interface PlayerState {
  scene: Scene;
  kind: CardKind;
  /** False for Wish cards: the greeting is the last part. */
  hasScare: boolean;
  /** The gesture between the greeting and the ending, or null for none (Requirement 41). */
  ritual: RitualKind | null;
  /** True during the mood-change overlay on the greeting's tail. Never set when a ritual is set. */
  transitioning: boolean;
  soundOn: boolean;
  /**
   * Animated cards: where the card starts. `scare` is the jumpscare preview. `afterRitual` resumes a
   * Dread card after the ritual, at the bleed.
   */
  cardFrom: "start" | "scare" | "afterRitual";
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
  /** Animated cards: the letter finished (before any Dread transition). Starts the ritual. */
  | { type: "LETTER_ENDED" }
  /** The ritual finished: the Wish reward ended, or the Dread second control was activated. */
  | { type: "RITUAL_DONE" }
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

export const playerStateFor = (hasScare: boolean, kind: CardKind = "video", ritual: RitualKind | null = null): PlayerState => ({
  scene: "sealed",
  kind,
  hasScare,
  ritual,
  transitioning: false,
  soundOn: false,
  cardFrom: "start",
  resumeScene: null,
  errorKind: null,
  run: 0,
});

/** A Dread video card's starting state. */
export const initialPlayerState: PlayerState = playerStateFor(true);

/** Scenes that Skip to Message leaves for the final card. */
const SKIPPABLE: Scene[] = ["greeting", "jumpscare", "card", "ritual", "error"];

export function playerReducer(state: PlayerState, event: PlayerEvent): PlayerState {
  switch (event.type) {
    case "OPEN":
      if (state.scene !== "sealed") return state;
      return { ...state, scene: state.kind === "card" ? "card" : "greeting", cardFrom: "start", transitioning: false, soundOn: true, run: state.run + 1 };
    case "OPEN_AT_SCARE":
      // Jumpscare preview in the creator: same player, starting at the cut. It skips the ritual.
      if (state.scene !== "sealed" || !state.hasScare) return state;
      return state.kind === "card"
        ? { ...state, scene: "card", cardFrom: "scare", soundOn: true, run: state.run + 1 }
        : { ...state, scene: "jumpscare", transitioning: false, soundOn: true, run: state.run + 1 };
    case "TRANSITION_START":
      // With a ritual the greeting ends plainly in both moods, so the wait reveals nothing.
      return state.scene === "greeting" && state.hasScare && state.ritual === null ? { ...state, transitioning: true } : state;
    case "GREETING_ENDED":
      if (state.scene !== "greeting") return state;
      return { ...state, scene: state.ritual ? "ritual" : state.hasScare ? "jumpscare" : "final", transitioning: false };
    case "LETTER_ENDED":
      return state.kind === "card" && state.scene === "card" && state.cardFrom === "start" && state.ritual ? { ...state, scene: "ritual" } : state;
    case "RITUAL_DONE":
      if (state.scene !== "ritual") return state;
      if (!state.hasScare) return { ...state, scene: "final" };
      // Not a fresh open: `run` stays, so the resting letter or the paused greeting is not remounted.
      return state.kind === "card" ? { ...state, scene: "card", cardFrom: "afterRitual" } : { ...state, scene: "jumpscare", transitioning: false };
    case "SCARE_ENDED":
      return state.scene === "jumpscare" ? { ...state, scene: "final" } : state;
    case "CARD_ENDED":
      return state.scene === "card" ? { ...state, scene: "final" } : state;
    case "SKIP":
      return SKIPPABLE.includes(state.scene) ? { ...state, scene: "final", transitioning: false, resumeScene: null, errorKind: null } : state;
    case "MEDIA_ERROR":
    case "PLAY_BLOCKED":
      return state.scene === "greeting" || state.scene === "jumpscare"
        ? { ...state, scene: "error", resumeScene: state.scene, errorKind: event.type === "MEDIA_ERROR" ? "media" : "blocked" }
        : state;
    case "CONTINUE": {
      if (state.scene !== "error") return state;
      // A media failure cannot be resumed; continuing moves past the broken clip.
      if (state.errorKind === "media") {
        const next: Scene = state.resumeScene !== "greeting" ? "final" : state.ritual ? "ritual" : state.hasScare ? "jumpscare" : "final";
        return { ...state, scene: next, resumeScene: null, errorKind: null, transitioning: false };
      }
      return { ...state, scene: state.resumeScene ?? "final", resumeScene: null, errorKind: null };
    }
    case "READ_MESSAGE":
      return state.scene === "error" ? { ...state, scene: "final", resumeScene: null, errorKind: null } : state;
    case "SOUND_ON":
      return { ...state, soundOn: true };
    case "MUTE":
      return { ...state, soundOn: false };
    case "RESET":
      return { ...playerStateFor(state.hasScare, state.kind, state.ritual), run: state.run };
    default:
      return state;
  }
}

/** Whether a scene is allowed to play media. Nothing plays before Open Letter, and the ritual plays none. */
export function scenePlaysMedia(scene: Scene): "greeting" | "jumpscare" | "card" | null {
  return scene === "greeting" || scene === "jumpscare" || scene === "card" ? scene : null;
}
