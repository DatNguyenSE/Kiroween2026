import manifestJson from "@/templates/manifest.json";
import type { Mood } from "./cards/types";

/** The only reader of templates/manifest.json (Requirement 24.1). */
export interface TemplateClip {
  label: string;
  /** Repository path of the file, used by scripts. */
  file: string;
  /** Public URL served by Next.js from /public. */
  src: string;
  durationMs: number;
  hasAudio: boolean;
  integratedLufs: number | null;
  truePeakDbtp: number | null;
  shortTermMaxLufs: number | null;
  momentaryMaxLufs: number | null;
}

/** The occasion look a Template belongs to (Requirement 35, carton box sprint: Christmas and Halloween only). */
export type OccasionTheme = "christmas" | "halloween";
export const OCCASION_THEMES: readonly OccasionTheme[] = ["christmas", "halloween"];
/**
 * The look of an occasion. Removed occasions (`congrats`, `custom`, `anniversary`, `birthday`) and any
 * unknown value (an old card row or a stale client) fall back to `halloween`, so `templateFor` never throws.
 */
export const themeOf = (occasion: string): OccasionTheme =>
  (OCCASION_THEMES as readonly string[]).includes(occasion) ? (occasion as OccasionTheme) : "halloween";

/** Animated cards are drawn by the Player (components/player/AnimatedCard.tsx); they have no video file. */
export type CardTheme = "christmas" | "halloween";
export interface CardSpec {
  theme: CardTheme;
  label: string;
  /** The letter, counted as the greeting in the Timed_Duration (36.2). 6000 for every card Template. */
  durationMs: number;
  /**
   * Dread only: after the ritual, the Card_Jumpscare, the bleed into the Ghost_Text, the burn and the dark
   * letter, counted as the scare (36.5). `lib/cards/duration.ts` adds the ritual time.
   */
  transitionMs: number;
}

interface TemplateBase {
  id: string;
  occasion: OccasionTheme;
  mood: Mood;
  label: string;
  license: string;
}
export interface VideoTemplate extends TemplateBase {
  kind: "video";
  greeting: TemplateClip;
  /** Dread only. */
  scare?: TemplateClip;
}
export interface CardTemplate extends TemplateBase {
  kind: "card";
  card: CardSpec;
}
export type TemplateEntry = VideoTemplate | CardTemplate;

export interface TemplateManifest {
  version: number;
  templates: TemplateEntry[];
}

export const manifest = manifestJson as TemplateManifest;

export function getTemplate(id: string): TemplateEntry | undefined {
  return manifest.templates.find((t) => t.id === id);
}

/** The Template the Creator uses for an occasion in a mood (35.3). Removed or unknown occasions use `themeOf`. */
export function templateFor(occasion: string, mood: Mood): TemplateEntry {
  const theme = themeOf(occasion);
  const t = manifest.templates.find((x) => x.occasion === theme && x.mood === mood);
  if (!t) throw new Error(`No ${mood} template for ${theme} in templates/manifest.json.`);
  return t;
}

/** Every video clip in the manifest, for scripts that check or attribute files. */
export function videoClips(m: TemplateManifest = manifest): Array<{ id: string; slot: "greeting" | "scare"; clip: TemplateClip }> {
  const out: Array<{ id: string; slot: "greeting" | "scare"; clip: TemplateClip }> = [];
  for (const t of m.templates) {
    if (t.kind !== "video") continue;
    out.push({ id: t.id, slot: "greeting", clip: t.greeting });
    if (t.scare) out.push({ id: t.id, slot: "scare", clip: t.scare });
  }
  return out;
}
