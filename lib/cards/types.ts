// Type-only: erased at build time, so no runtime cycle with lib/templates.ts and no manifest in client bundles.
import type { OccasionTheme } from "../templates";

export type Slot = "greeting" | "scare";

/** The Sender's mood (Requirements 30 to 34). Wish cards have no jumpscare. */
export type Mood = "wish" | "dread";
export const MOODS: readonly Mood[] = ["wish", "dread"];
export const parseMood = (v: unknown): Mood => (v === "wish" ? "wish" : "dread");
/** The Creator route: a missing or unknown value means Wish (A19). */
export const moodFromQuery = (v: unknown): Mood => (v === "dread" ? "dread" : "wish");

export type SlotChoice =
  | { kind: "template"; templateId: string }
  | { kind: "upload"; mediaAssetId: string };

export const FONT_PRESETS = [
  { id: "nosifer", label: "Dripping (Nosifer)", family: "'Nosifer', 'Creepster', cursive", horror: true, moods: ["dread"] },
  { id: "creepster", label: "Creepy (Creepster)", family: "'Creepster', cursive", horror: true, moods: ["dread"] },
  { id: "fell", label: "Old Letter (IM Fell English)", family: "'IM Fell English', Georgia, serif", horror: false, moods: ["dread"] },
  { id: "playfair", label: "Elegant (Playfair Display)", family: "'Playfair Display', Georgia, serif", horror: false, moods: ["wish"] },
  { id: "script", label: "Handwritten (Dancing Script)", family: "'Dancing Script', cursive", horror: false, moods: ["wish"] },
  { id: "clear", label: "Clear (Atkinson Hyperlegible)", family: "'Atkinson Hyperlegible', system-ui, sans-serif", horror: false, moods: ["wish", "dread"] },
] as const;

export type FontPresetId = (typeof FONT_PRESETS)[number]["id"];

/** Font presets offered in a mood (31.2, 31.4). */
export const fontsFor = (mood: Mood) => FONT_PRESETS.filter((f) => (f.moods as readonly Mood[]).includes(mood));

/**
 * Text style and placement. x and y are fractions (0..1) of the visible
 * frame and mark the center of the text box. size is a fraction of the frame
 * height so the composition scales with the frame (Requirement 3.5, 3.6).
 */
export interface TextStyle {
  font: FontPresetId;
  size: number;
  color: string;
  x: number;
  y: number;
}

/**
 * The occasions a Sender can pick (Requirement 35.1, carton box sprint 2026-12-03: Christmas and Halloween
 * only). Each has its own Templates. Stored rows may still say `congrats` or `custom`; they play in the
 * Halloween look (`themeOf` in lib/templates.ts).
 */
export const OCCASIONS = [
  { id: "christmas", label: "Christmas" },
  { id: "halloween", label: "Halloween" },
] as const;

export type OccasionId = (typeof OCCASIONS)[number]["id"];

/** An occasion from a link such as `/create?occasion=christmas`; anything unknown means none. */
export const occasionFromQuery = (v: unknown): OccasionId | undefined => OCCASIONS.find((o) => o.id === v)?.id;

/** Everything the shared Player needs. Identical for preview, recipient and demo. */
export interface PlayableClip {
  src: string;
  durationMs: number;
  hasAudio: boolean;
  /** Integrated loudness after processing, null when silent. */
  integratedLufs: number | null;
}

export interface PlayableCard {
  mood: Mood;
  /** The occasion look: picks the envelope (38.1). */
  theme: OccasionTheme;
  /**
   * `card`: an Animated_Card drawn by the Player; `greeting` and `scare` carry only durations (36.2, 36.5).
   * `video`: the greeting (and scare) clips play inside the flown-in card frame (37.1).
   */
  kind: "video" | "card";
  /** The Animated_Card design, set when kind is `card`. */
  cardTheme: "christmas" | "halloween" | null;
  recipientName: string;
  openingText: string;
  finalMessage: string;
  senderName: string | null;
  overlayStyle: TextStyle;
  finalStyle: TextStyle;
  greeting: PlayableClip;
  /** Null for Wish cards, which end after the greeting (32.3). */
  scare: PlayableClip | null;
  /** Gain in dB (<= 0) the player applies to the jumpscare. */
  scareGainDb: number;
  /** The spirit board challenge (45): word is 3 to 12 letters A to Z. Null for Wish cards. */
  spirit: { word: string; clue: string } | null;
}
