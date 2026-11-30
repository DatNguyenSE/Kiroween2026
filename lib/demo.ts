import { scareGainDb } from "./audio-rules";
import type { PlayableCard } from "./cards/types";
import { manifest } from "./templates";

/**
 * Judge demo: bundled template clips and a sample anniversary greeting.
 * Built in memory on every request; no card row, no upload, no expiry
 * (Requirement 18.2–18.4).
 */
export function demoCard(): PlayableCard {
  const t = manifest.templates[0];
  return {
    // The judge demo shows the full prank (18.2): a Dread card.
    mood: "dread",
    recipientName: "Sam",
    openingText: "Happy 5th anniversary, Sam!",
    finalMessage: "Five years, one tiny scare.\nThank you for every ordinary day that felt like a celebration.\nI love you.",
    senderName: "Alex",
    overlayStyle: { font: "creepster", size: 0.062, color: "#fff7e6", x: 0.5, y: 0.22 },
    finalStyle: { font: "fell", size: 0.056, color: "#3b0d0c", x: 0.5, y: 0.47 },
    greeting: { src: t.greeting.src, durationMs: t.greeting.durationMs, hasAudio: t.greeting.hasAudio, integratedLufs: t.greeting.integratedLufs },
    scare: { src: t.scare.src, durationMs: t.scare.durationMs, hasAudio: t.scare.hasAudio, integratedLufs: t.scare.integratedLufs },
    scareGainDb: scareGainDb(t.greeting, t.scare),
  };
}
