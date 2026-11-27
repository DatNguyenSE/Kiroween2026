export type Slot = "greeting" | "scare";

export type SlotChoice =
  | { kind: "template"; templateId: string }
  | { kind: "upload"; mediaAssetId: string };

export const FONT_PRESETS = [
  { id: "nosifer", label: "Dripping (Nosifer)", family: "'Nosifer', 'Creepster', cursive", horror: true },
  { id: "creepster", label: "Creepy (Creepster)", family: "'Creepster', cursive", horror: true },
  { id: "fell", label: "Old Letter (IM Fell English)", family: "'IM Fell English', Georgia, serif", horror: false },
  { id: "clear", label: "Clear (Atkinson Hyperlegible)", family: "'Atkinson Hyperlegible', system-ui, sans-serif", horror: false },
] as const;

export type FontPresetId = (typeof FONT_PRESETS)[number]["id"];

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

export const OCCASIONS = [
  { id: "birthday", label: "Birthday" },
  { id: "anniversary", label: "Anniversary" },
  { id: "graduation", label: "Graduation" },
  { id: "ceremony", label: "Ceremony" },
  { id: "job-offer", label: "Job offer" },
  { id: "halloween", label: "Halloween" },
  { id: "custom", label: "Custom occasion" },
] as const;

export type OccasionId = (typeof OCCASIONS)[number]["id"];

/** Everything the shared Player needs. Identical for preview, recipient and demo. */
export interface PlayableClip {
  src: string;
  durationMs: number;
  hasAudio: boolean;
  /** Integrated loudness after processing, null when silent. */
  integratedLufs: number | null;
}

export interface PlayableCard {
  recipientName: string;
  openingText: string;
  finalMessage: string;
  senderName: string | null;
  overlayStyle: TextStyle;
  finalStyle: TextStyle;
  greeting: PlayableClip;
  scare: PlayableClip;
  /** Gain in dB (<= 0) the player applies to the jumpscare. */
  scareGainDb: number;
}
