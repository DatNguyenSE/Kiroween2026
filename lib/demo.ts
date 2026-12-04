import type { PlayableCard } from "./cards/types";
import { sampleCard } from "./sample-card";

/** The judges' letter (Requirement 44). Shown on the envelope and the final card; no twist words. */
export const DEMO_LETTER = {
  /** The envelope reads "For the Kiroween judges". */
  recipientName: "the Kiroween judges",
  /** The envelope reads "Sealed by the Wish & Dread team"; the final card "With love, the Wish & Dread team". */
  senderName: "the Wish & Dread team",
  openingText: "Happy Kiroween, judges!",
  /** Short enough to read in the 3.5 s the letter covers the box (SPIRIT.tooEasyHoldMs). */
  finalMessage: "Thank you for braving our little box of terror.\nMay your Halloween be all treats, candlelight and friendly ghosts.",
} as const;

/** The judges spell the spirit who helped build the project (45). */
export const DEMO_SPIRIT = {
  word: "KIRO",
  clue: "Spell the name of the spirit who helped build this.",
} as const;

/**
 * Judge demo: the Halloween Dread Animated_Card addressed to the judges (team decision 2026-12-04: the demo is a
 * Halloween letter, with the Halloween card on the table).
 * Built in memory from the Template_Manifest on every request; no card row, no upload, no expiry
 * (Requirements 18.2 to 18.4, 44.1 to 44.5). The overlay and final styles are the Christmas Dread defaults.
 */
export function demoCard(): PlayableCard {
  const card = sampleCard("halloween", "dread", { ...DEMO_LETTER });
  if (card.kind !== "card" || card.cardTheme !== "halloween") throw new Error("The Halloween Dread template must be an animated card.");
  return { ...card, spirit: { ...DEMO_SPIRIT } };
}
