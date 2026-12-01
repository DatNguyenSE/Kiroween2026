import type { Mood, OccasionId, TextStyle } from "./types";

/**
 * Editable default text suggested from the occasion and name (Requirement 1.2), in the voice of the
 * mood (31.7): sincere for Wish, teasing for Dread.
 */
export function suggestText(occasion: OccasionId, recipientName: string, customOccasion = "", mood: Mood = "dread"): { opening: string; final: string } {
  const name = recipientName.trim() || "you";
  const custom = customOccasion.trim();
  const wish = mood === "wish";
  switch (occasion) {
    case "birthday":
      return {
        opening: `Happy birthday, ${name}!`,
        final: wish
          ? `Happy birthday, ${name}. I hope this year is full of small joys and big laughs. You deserve all of them.`
          : `Happy birthday, ${name}. Sorry for the scare. I hope this year brings you nothing but good surprises.`,
      };
    case "anniversary":
      return {
        opening: `Happy anniversary, ${name}!`,
        final: wish
          ? `Happy anniversary, ${name}. Every year with you is my favorite chapter. I love you.`
          : `Happy anniversary, ${name}. Every year with you is my favorite kind of surprise. I love you.`,
      };
    case "christmas":
      return {
        opening: `Merry Christmas, ${name}!`,
        final: wish
          ? `Merry Christmas, ${name}. Wishing you a warm, bright season and a year full of good things.`
          : `Merry Christmas, ${name}. Sorry about the fright. You are on my nice list, always.`,
      };
    case "congrats":
      return {
        opening: `Congratulations, ${name}!`,
        final: wish
          ? `Congratulations, ${name}! You worked so hard for this. I am so proud of you.`
          : `Congratulations, ${name}. Sorry for the scare. You earned every bit of this.`,
      };    case "halloween":
      return {
        opening: `Happy Halloween, ${name}!`,
        final: wish ? `Happy Halloween, ${name}. Here is to sweet treats and good company.` : `Happy Halloween, ${name}. Thanks for being a good sport. Treats are on me.`,
      };
    case "custom":
    default:
      if (wish) {
        return custom
          ? { opening: `Happy ${custom}, ${name}!`, final: `Happy ${custom}, ${name}. Thinking of you and wishing you every good thing.` }
          : { opening: `Something special for ${name}!`, final: `${name}, thinking of you and wishing you every good thing.` };
      }
      return custom
        ? { opening: `Happy ${custom}, ${name}!`, final: `Happy ${custom}, ${name}. Sorry for the fright. You deserve every good thing.` }
        : { opening: `Something special for ${name}!`, final: `${name}, sorry for the fright. You deserve every good thing.` };
  }
}

/** Auto Style presets (Requirement 3.1). The Dread pair is the original look. */
export const AUTO_OVERLAY_STYLE: TextStyle = { font: "creepster", size: 0.06, color: "#fff7e6", x: 0.5, y: 0.2 };
export const AUTO_FINAL_STYLE: TextStyle = { font: "fell", size: 0.055, color: "#3b0d0c", x: 0.5, y: 0.5 };
export const AUTO_STYLES: Record<Mood, { overlay: TextStyle; final: TextStyle }> = {
  dread: { overlay: AUTO_OVERLAY_STYLE, final: AUTO_FINAL_STYLE },
  wish: {
    overlay: { font: "playfair", size: 0.058, color: "#ffffff", x: 0.5, y: 0.2 },
    final: { font: "script", size: 0.062, color: "#1f2a44", x: 0.5, y: 0.48 },
  },
};

/**
 * Auto Style over an Animated_Card (36.1): dark ink on cream paper. The Dread card uses the old-letter face
 * so it looks exactly like an ordinary letter until it burns.
 */
export const CARD_AUTO_OVERLAY: Record<"christmas" | "halloween", Record<Mood, TextStyle>> = {
  christmas: {
    wish: { font: "script", size: 0.064, color: "#8b1e24", x: 0.5, y: 0.36 },
    dread: { font: "fell", size: 0.06, color: "#3b0d0c", x: 0.5, y: 0.36 },
  },
  halloween: {
    wish: { font: "script", size: 0.064, color: "#5b2a86", x: 0.5, y: 0.42 },
    dread: { font: "fell", size: 0.06, color: "#3b0d0c", x: 0.5, y: 0.42 },
  },
};

export const TEXT_COLORS = ["#fff7e6", "#ffd166", "#ff5d73", "#8b0000", "#3b0d0c", "#1b1b1b", "#c9f2ff"] as const;
export const TEXT_COLORS_BY_MOOD: Record<Mood, readonly string[]> = {
  dread: TEXT_COLORS,
  wish: ["#ffffff", "#1f2a44", "#b8232f", "#f2c94c", "#5aa9c4", "#e98aa5", "#2f6f3e"],
};

export const SIZE_RANGE = { min: 0.03, max: 0.11 } as const;
