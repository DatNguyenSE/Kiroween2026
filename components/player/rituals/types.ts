import type { Mood } from "@/lib/cards/types";
import type { SfxName } from "../sfx";

/**
 * wait: before the gesture is complete (identical in both moods).
 * reward: Wish, the warm payoff (RITUAL.rewardMs), then onDone.
 * dud: Dread, the fake-out (RITUAL.fakeoutMs).
 * again: Dread, the second control is shown and focused; its click calls onDone.
 */
export type RitualStep = "wait" | "reward" | "dud" | "again";

export interface RitualProps {
  mood: Mood;
  reduced: boolean;
  sfx?: (name: SfxName) => void;
  /**
   * Wish: called by a timer after the reward.
   * Dread: called SYNCHRONOUSLY inside the second button's click handler, so the Player can start
   * the scare video in the same user activation (iOS).
   */
  onDone: () => void;
}
