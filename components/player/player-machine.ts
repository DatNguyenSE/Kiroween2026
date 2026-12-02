import { SPIRIT } from "@/lib/config";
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
 * Dread cards with a spirit challenge (`spirit: true`, Requirements 45 to 48) take their own path, whatever
 * the template kind. The template clips and the ritual stay in the data but are not played:
 *   sealed -> OPEN -> refuse (the seal holds) -> REFUSED_DONE -> board (the spirit board)
 *   board -> SPIRIT_WRONG -> hand (kind "wrong", after a silence) -> HAND_IMPACT -> aftermath
 *   board -> SPIRIT_RIGHT -> opened (the letter rises) -> OPENED_DONE -> hand (kind "tooEasy") -> aftermath
 *   aftermath -> RETRY (wrong only: a fresh board, attempts + 1) | READ -> final
 * Skip works in board and opened, not during hand or aftermath. The jumpscare preview (OPEN_AT_SCARE)
 * goes straight to hand, kind "wrong".
 *
 * The gift box (`box: true`, Requirements 49 to 51) replaces the envelope for every card. The template
 * clips and the rituals stay in the data but are not played:
 *   Wish:  box -> BOX_OPEN -> opening (the lid lifts, the surprise) -> BOX_OPENED -> final
 *   Dread: box -> BOX_OPEN -> locked (the lid will not lift) -> BOX_OPENED -> board
 *          board -> SPIRIT_MISS (misses + 1, up to SPIRIT.lives; the board stays) ...
 *          board -> SPIRIT_WRONG (the last miss) -> hand (kind "wrong", misses = lives) -> HAND_IMPACT -> aftermath
 *          board -> SPIRIT_RIGHT -> opened (the lid lifts, the card) -> OPENED_DONE -> hand (kind "tooEasy")
 *          aftermath -> RETRY (wrong only: a fresh board, misses 0, attempts + 1) | READ -> final
 * Skip works in opening, locked, board and opened. The jumpscare preview (OPEN_AT_SCARE) goes from the box
 * straight to hand, kind "wrong".
 *
 * The Open Letter (or Open the box) tap turns sound on (39.1, 49.7). The recipient never picks the mood (32.2).
 */
export type Scene =
  | "box"
  | "opening"
  | "locked"
  | "sealed"
  | "greeting"
  | "jumpscare"
  | "card"
  | "ritual"
  | "refuse"
  | "board"
  | "opened"
  | "hand"
  | "aftermath"
  | "final"
  | "error";
export type CardKind = "video" | "card";
export type ScareKind = "wrong" | "tooEasy";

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
  /** Dread cards with a spirit challenge: OPEN leads to the spirit board instead of the template. */
  spirit: boolean;
  /** Spirit flow: how many times the recipient chose Try again. 0 on the first board. */
  attempts: number;
  /** Spirit flow: which Hand_Scare runs (or ran), null before one is decided. */
  scareKind: ScareKind | null;
  /** The gift box flow: the card starts at the closed box instead of the envelope. */
  box: boolean;
  /** Box flow, Dread: wrong letters on the current board, 0 to SPIRIT.lives. Never shown as a number. */
  misses: number;
}

export interface PlayerOptions {
  spirit?: boolean;
  box?: boolean;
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
  | { type: "RESET" }
  /** Spirit flow: the envelope finished refusing to open. */
  | { type: "REFUSED_DONE" }
  /** Spirit flow: the board reported a wrong letter. */
  | { type: "SPIRIT_WRONG" }
  /** Spirit flow: the board reported the whole word. */
  | { type: "SPIRIT_RIGHT" }
  /** Spirit flow: the opened letter has been shown for SPIRIT.tooEasyHoldMs. */
  | { type: "OPENED_DONE" }
  /** Spirit flow: the hand slammed the glass. */
  | { type: "HAND_IMPACT" }
  /** Spirit flow: "Try again" after a wrong letter. */
  | { type: "RETRY" }
  /** Spirit flow: "Read the letter". */
  | { type: "READ" }
  /** Box flow: the "Open the box" tap. */
  | { type: "BOX_OPEN" }
  /** Box flow: GiftBox onOpened (Wish: the surprise ended; Dread: the locked lid finished). */
  | { type: "BOX_OPENED" }
  /** Box flow, Dread: the board refused a wrong letter (onMiss). */
  | { type: "SPIRIT_MISS" };

export const playerStateFor = (hasScare: boolean, kind: CardKind = "video", ritual: RitualKind | null = null, options: PlayerOptions = {}): PlayerState => ({
  scene: options.box ? "box" : "sealed",
  kind,
  hasScare,
  ritual,
  transitioning: false,
  soundOn: false,
  cardFrom: "start",
  resumeScene: null,
  errorKind: null,
  run: 0,
  spirit: options.spirit ?? false,
  attempts: 0,
  scareKind: null,
  box: options.box ?? false,
  misses: 0,
});

/** A Dread video card's starting state (without a spirit challenge). */
export const initialPlayerState: PlayerState = playerStateFor(true);

/** Scenes that Skip to Message leaves for the final card. Not refuse, hand or aftermath (48.2). */
const SKIPPABLE: Scene[] = ["greeting", "jumpscare", "card", "ritual", "opening", "locked", "board", "opened", "error"];

export function playerReducer(state: PlayerState, event: PlayerEvent): PlayerState {
  switch (event.type) {
    case "OPEN":
      if (state.scene !== "sealed") return state;
      if (state.spirit) return { ...state, scene: "refuse", soundOn: true, attempts: 0, scareKind: null, transitioning: false, run: state.run + 1 };
      return { ...state, scene: state.kind === "card" ? "card" : "greeting", cardFrom: "start", transitioning: false, soundOn: true, run: state.run + 1 };
    case "BOX_OPEN":
      if (!state.box || state.scene !== "box") return state;
      return state.spirit
        ? { ...state, scene: "locked", soundOn: true, misses: 0, attempts: 0, scareKind: null, transitioning: false, run: state.run + 1 }
        : { ...state, scene: "opening", soundOn: true, transitioning: false, run: state.run + 1 };
    case "BOX_OPENED":
      if (state.scene === "opening") return { ...state, scene: "final" };
      if (state.scene === "locked") return { ...state, scene: "board", misses: 0, scareKind: null };
      return state;
    case "SPIRIT_MISS":
      return state.box && state.scene === "board" ? { ...state, misses: Math.min(SPIRIT.lives, state.misses + 1) } : state;
    case "OPEN_AT_SCARE":
      // Jumpscare preview in the creator: same player, starting at the cut. It skips the ritual.
      if (state.scene !== (state.box ? "box" : "sealed")) return state;
      if (state.spirit) return { ...state, scene: "hand", scareKind: "wrong", attempts: 0, misses: state.box ? SPIRIT.lives : 0, soundOn: true, transitioning: false, run: state.run + 1 };
      if (state.box || !state.hasScare) return state;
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
      return { ...playerStateFor(state.hasScare, state.kind, state.ritual, { spirit: state.spirit, box: state.box }), run: state.run };
    case "REFUSED_DONE":
      return state.scene === "refuse" ? { ...state, scene: "board", scareKind: null } : state;
    case "SPIRIT_WRONG":
      if (state.scene !== "board") return state;
      // Box flow: the last wrong letter, so the room is at its darkest whatever the board counted.
      return { ...state, scene: "hand", scareKind: "wrong", misses: state.box ? SPIRIT.lives : state.misses };
    case "SPIRIT_RIGHT":
      return state.scene === "board" ? { ...state, scene: "opened", scareKind: "tooEasy" } : state;
    case "OPENED_DONE":
      return state.scene === "opened" ? { ...state, scene: "hand", scareKind: "tooEasy" } : state;
    case "HAND_IMPACT":
      return state.scene === "hand" ? { ...state, scene: "aftermath" } : state;
    case "RETRY":
      // Only a wrong letter offers Try again; after "too easy" the letter is the only way on.
      return state.scene === "aftermath" && state.scareKind === "wrong" ? { ...state, scene: "board", scareKind: null, misses: 0, attempts: state.attempts + 1 } : state;
    case "READ":
      return state.scene === "aftermath" ? { ...state, scene: "final" } : state;
    default:
      return state;
  }
}

/** Whether a scene is allowed to play media. Nothing plays before Open Letter, and the ritual plays none. */
export function scenePlaysMedia(scene: Scene): "greeting" | "jumpscare" | "card" | null {
  return scene === "greeting" || scene === "jumpscare" || scene === "card" ? scene : null;
}
