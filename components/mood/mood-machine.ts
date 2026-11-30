/**
 * Mood choice state machine: the recipient's Wish or Dread card (Requirement 30). Pure and DOM-free, like `player-machine.ts`
 * and `backdrop-machine.ts`, so every rule is unit tested.
 *
 *   choose --PICK--> spreading --SPREAD_DONE--> chosen --RESET--> choose
 *
 * In instant mode (reduced motion) PICK goes straight to `chosen`: nothing spreads.
 */
export type Mood = "wish" | "dread";
export type MoodPhase = "choose" | "spreading" | "chosen";

export interface MoodState {
  phase: MoodPhase;
  /** The last card picked. Null only before the first pick. */
  mood: Mood | null;
  /** Reduced motion: the new look appears at once, with no spreading wash. */
  instant: boolean;
}

export type MoodEvent = { type: "PICK"; mood: Mood } | { type: "SPREAD_DONE" } | { type: "RESET" } | { type: "SET_INSTANT" };

export const initialMoodState = (instant = false): MoodState => ({ phase: "choose", mood: null, instant });

export function moodReducer(state: MoodState, event: MoodEvent): MoodState {
  switch (event.type) {
    case "PICK":
      // Only the first pick counts, so a double click cannot restart the wash.
      if (state.phase !== "choose") return state;
      return { ...state, mood: event.mood, phase: state.instant ? "chosen" : "spreading" };
    case "SPREAD_DONE":
      return state.phase === "spreading" ? { ...state, phase: "chosen" } : state;
    case "RESET":
      // `mood` keeps the last pick so the wash can fade out in its own colors.
      return { ...state, phase: "choose" };
    case "SET_INSTANT":
      return { ...state, instant: true, phase: state.phase === "spreading" ? "chosen" : state.phase };
    default:
      return state;
  }
}

export interface MoodCopy {
  /** Name on the card. */
  name: string;
  /** Short line on the card. It speaks of a mood, never of what comes next. */
  tagline: string;
  /** Announced to screen readers when the look changes. */
  announce: string;
}

export const MOOD_COPY: Record<Mood, MoodCopy> = {
  wish: {
    name: "Wish",
    tagline: "A warm mood",
    announce: "Wish chosen. The page fills with warm candlelight.",
  },
  dread: {
    name: "Dread",
    tagline: "A darker mood",
    announce: "Dread chosen. The page turns dark red.",
  },
};

export const MOODS: readonly Mood[] = ["wish", "dread"];

/** Longest time the wash may take before the page moves on anyway (stalled or hidden tab). */
export const SPREAD_TIMEOUT_MS = 2200;
