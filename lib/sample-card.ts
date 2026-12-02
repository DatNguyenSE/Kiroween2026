import { scareGainDb } from "./audio-rules";
import { AUTO_STYLES, CARD_AUTO_OVERLAY, suggestText } from "./cards/defaults";
import type { Mood, OccasionId, PlayableCard, TextStyle } from "./cards/types";
import { spiritDefaults } from "./cards/spirit";
import { templateFor, themeOf } from "./templates";

/**
 * A complete in-memory card for one occasion and mood, built only from the Template_Manifest and the
 * default text. Used by the judge demo and the local review pages. Never touches the database.
 */
export function sampleCard(
  occasion: OccasionId,
  mood: Mood,
  text: { recipientName: string; senderName: string | null; openingText?: string; finalMessage?: string; overlayStyle?: TextStyle; finalStyle?: TextStyle },
): PlayableCard {
  const t = templateFor(occasion, mood);
  const words = suggestText(occasion, text.recipientName, "", mood);
  const base = {
    mood,
    theme: themeOf(occasion),
    recipientName: text.recipientName,
    openingText: text.openingText ?? words.opening,
    finalMessage: text.finalMessage ?? words.final,
    senderName: text.senderName,
    finalStyle: text.finalStyle ?? AUTO_STYLES[mood].final,
    // Dread samples get the default challenge from the sender name (45).
    spirit: mood === "dread" ? spiritDefaults(text.senderName, "", "") : null,
  };
  if (t.kind === "card") {
    return {
      ...base,
      kind: "card",
      cardTheme: t.card.theme,
      overlayStyle: text.overlayStyle ?? CARD_AUTO_OVERLAY[t.card.theme][mood],
      greeting: { src: "", durationMs: t.card.durationMs, hasAudio: false, integratedLufs: null },
      scare: mood === "dread" ? { src: "", durationMs: t.card.transitionMs, hasAudio: false, integratedLufs: null } : null,
      scareGainDb: 0,
    };
  }
  const g = t.greeting;
  const s = mood === "dread" ? t.scare ?? null : null;
  return {
    ...base,
    kind: "video",
    cardTheme: null,
    overlayStyle: text.overlayStyle ?? AUTO_STYLES[mood].overlay,
    greeting: { src: g.src, durationMs: g.durationMs, hasAudio: g.hasAudio, integratedLufs: g.integratedLufs },
    scare: s ? { src: s.src, durationMs: s.durationMs, hasAudio: s.hasAudio, integratedLufs: s.integratedLufs } : null,
    scareGainDb: s ? scareGainDb(g, s) : 0,
  };
}
