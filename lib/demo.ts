import { scareGainDb } from "./audio-rules";
import type { PlayableCard } from "./cards/types";
import { templateFor } from "./templates";
/**
 * Judge demo: bundled template clips and a sample anniversary greeting.
 * Built in memory on every request; no card row, no upload, no expiry
 * (Requirement 18.2–18.4).
 */
export function demoCard(): PlayableCard {
  const t = templateFor("anniversary", "dread");
  if (t.kind !== "video" || !t.scare) throw new Error("The anniversary Dread template must be a video pair.");
  const g = t.greeting;
  const s = t.scare;
  return {
    // The judge demo shows the full prank (18.2): a Dread card.
    mood: "dread",
    theme: "anniversary",
    kind: "video",
    cardTheme: null,
    recipientName: "Sam",
    openingText: "Happy 5th anniversary, Sam!",
    finalMessage: "Five years, one tiny scare.\nThank you for every ordinary day that felt like a celebration.\nI love you.",
    senderName: "Alex",
    overlayStyle: { font: "creepster", size: 0.062, color: "#fff7e6", x: 0.5, y: 0.22 },
    finalStyle: { font: "fell", size: 0.056, color: "#3b0d0c", x: 0.5, y: 0.47 },
    greeting: { src: g.src, durationMs: g.durationMs, hasAudio: g.hasAudio, integratedLufs: g.integratedLufs },
    scare: { src: s.src, durationMs: s.durationMs, hasAudio: s.hasAudio, integratedLufs: s.integratedLufs },
    scareGainDb: scareGainDb(g, s),
  };
}