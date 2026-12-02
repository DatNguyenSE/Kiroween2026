import { LIMITS } from "../config";
import { ritualAddedMs, ritualFor } from "../rituals";
import { themeOf } from "../templates";
import type { Mood } from "./types";

/**
 * The Timed_Duration (Requirement 41.18, design "Rituals > Timed_Duration"). Pure and client-safe: the
 * server (publish), the Creator meter and `check:templates` all call it, so their numbers agree.
 *
 *   Wish:  greeting + RITUAL.rewardMs
 *   Dread: greeting + RITUAL.fakeoutMs + scare
 *          scare = Scare_Clip + LIMITS.transitionAddedMs   (video Template or Upload)
 *          scare = card.transitionMs                        (Animated_Card)
 *
 * The ritual follows the occasion, also for uploaded clips (41.14). The time the Recipient takes to act is
 * not counted: nothing plays while the ritual waits.
 */
export interface DurationInput {
  mood: Mood;
  /** The occasion ID (or its theme). Removed and unknown values use the Halloween theme, like `themeOf`. */
  occasion: string;
  /** The Greeting_Clip, or the Animated_Card letter (`card.durationMs`). */
  greetingMs: number;
  /** Dread: the Scare_Clip, or `card.transitionMs` for an Animated_Card. Ignored for Wish. */
  scareMs?: number;
  /** `card`: an Animated_Card, whose transition already holds the scare, so no cut is added. */
  kind: "video" | "card";
}

export interface DurationParts {
  greetingMs: number;
  /** The fixed ritual playback: the Wish reward or the Dread fake-out. */
  ritualMs: number;
  /** Dread only: the scare including any added cut. 0 for Wish. */
  scareMs: number;
  totalMs: number;
}

export function timedDuration({ mood, occasion, greetingMs, scareMs = 0, kind }: DurationInput): DurationParts {
  const ritualMs = ritualAddedMs(mood, ritualFor(themeOf(occasion)));
  const scare = mood === "dread" ? scareMs + (kind === "card" ? 0 : LIMITS.transitionAddedMs) : 0;
  return { greetingMs, ritualMs, scareMs: scare, totalMs: greetingMs + ritualMs + scare };
}

export const timedDurationMs = (input: DurationInput): number => timedDuration(input).totalMs;
