import type { PlayableCard } from "./cards/types";
import { sampleCard } from "./sample-card";

/** The judges' letter (Requirement 44). Shown on the envelope and the final card; no twist words. */
export const DEMO_LETTER = {
  /** The envelope reads "For the Kiroween judges". */
  recipientName: "the Kiroween judges",
  /** The envelope reads "Sealed by the Wish & Dread team"; the final card "With love, the Wish & Dread team". */
  senderName: "the Wish & Dread team",
  openingText: "Merry Kiroween, judges!",
  finalMessage: "Thank you for opening this letter, and for every hour you spend playing our projects.\nWe hope the scare was worth it.",
} as const;

/** The judges spell the spirit who helped build the project (45). */
export const DEMO_SPIRIT = {
  word: "KIRO",
  clue: "Spell the name of the spirit who helped build this.",
} as const;

/**
 * Judge demo: the Christmas Dread Animated_Card addressed to the judges, with the unwrap Ritual.
 * Built in memory from the Template_Manifest on every request; no card row, no upload, no expiry
 * (Requirements 18.2 to 18.4, 44.1 to 44.5). The overlay and final styles are the Christmas Dread defaults.
 */
export function demoCard(): PlayableCard {
  const card = sampleCard("christmas", "dread", { ...DEMO_LETTER });
  if (card.kind !== "card" || card.cardTheme !== "christmas") throw new Error("The Christmas Dread template must be an animated card.");
  return { ...card, spirit: { ...DEMO_SPIRIT } };
}
