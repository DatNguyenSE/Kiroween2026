import type { Mood, TextStyle } from "./types";

/**
 * Editable default text suggested from the occasion and name (Requirement 1.2), in the voice of the
 * mood (31.7): sincere for Wish, teasing for Dread. Removed or unknown occasions get the Halloween text,
 * like `themeOf`. `customOccasion` is kept for older callers and ignored.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept so older callers keep their argument order
export function suggestText(occasion: string, recipientName: string, _customOccasion = "", mood: Mood = "dread"): { opening: string; final: string } {
  const name = recipientName.trim() || "you";
  const wish = mood === "wish";
  if (occasion === "christmas") {
    return {
      opening: `Merry Christmas, ${name}!`,
      final: wish
        ? `Merry Christmas, ${name}. Wishing you a warm, bright season and a year full of good things.`
        : `Merry Christmas, ${name}. Sorry about the fright. You are on my nice list, always.`,
    };
  }
  return {
    opening: `Happy Halloween, ${name}!`,
    final: wish ? `Happy Halloween, ${name}. Here is to sweet treats and good company.` : `Happy Halloween, ${name}. Thanks for being a good sport. Treats are on me.`,
  };
}
/**
 * Auto Style presets (Requirement 3.1). The opening text is the same in both moods, because the greeting and
 * the ritual wait must look identical until the first gesture (32.4, 41.3). Only the final card differs:
 * the Dread pair keeps the original old-letter look.
 */
export const AUTO_OVERLAY_STYLE: TextStyle = { font: "playfair", size: 0.058, color: "#ffffff", x: 0.5, y: 0.2 };
export const AUTO_FINAL_STYLE: TextStyle = { font: "fell", size: 0.055, color: "#3b0d0c", x: 0.5, y: 0.5 };
export const AUTO_STYLES: Record<Mood, { overlay: TextStyle; final: TextStyle }> = {
  dread: { overlay: AUTO_OVERLAY_STYLE, final: AUTO_FINAL_STYLE },
  wish: {
    overlay: AUTO_OVERLAY_STYLE,
    final: { font: "script", size: 0.062, color: "#1f2a44", x: 0.5, y: 0.48 },
  },
};

/**
 * Auto Style over an Animated_Card (36.1): dark ink on cream paper. The Dread letter wears the Wish letter's
 * style, so it looks exactly like the Wish card until it burns (32.4, 41.3).
 */
const CHRISTMAS_LETTER: TextStyle = { font: "script", size: 0.064, color: "#8b1e24", x: 0.5, y: 0.36 };
const HALLOWEEN_LETTER: TextStyle = { font: "script", size: 0.064, color: "#5b2a86", x: 0.5, y: 0.42 };
export const CARD_AUTO_OVERLAY: Record<"christmas" | "halloween", Record<Mood, TextStyle>> = {
  christmas: { wish: CHRISTMAS_LETTER, dread: CHRISTMAS_LETTER },
  halloween: { wish: HALLOWEEN_LETTER, dread: HALLOWEEN_LETTER },
};

export const TEXT_COLORS = ["#fff7e6", "#ffd166", "#ff5d73", "#8b0000", "#3b0d0c", "#1b1b1b", "#c9f2ff"] as const;
export const TEXT_COLORS_BY_MOOD: Record<Mood, readonly string[]> = {
  dread: TEXT_COLORS,
  wish: ["#ffffff", "#1f2a44", "#b8232f", "#f2c94c", "#5aa9c4", "#e98aa5", "#2f6f3e"],
};

export const SIZE_RANGE = { min: 0.03, max: 0.11 } as const;
