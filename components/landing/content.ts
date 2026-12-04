import type { Mood, OccasionId } from "@/lib/cards/types";

/**
 * Words for the landing page in each mood (Requirement 30). Both scenes render the same structure
 * from this, so every section sits in the same place when the wash turns one into the other.
 */
export interface Step {
  title: string;
  body: string;
}
/** The example scenes. Each has a Wish photo and a Dread twin of the same composition. */
export type BannerScene = "christmas" | "halloween";
export interface Banner {
  key: string;
  occasion: OccasionId;
  /** Background picture, see `bannerSrc`. */
  scene: BannerScene;
  title: string;
  body: string;
  action: string;
}
export interface SiteCopy {
  headline: string;
  sub: string;
  primary: string;
  secondary: string;
  /** The one card in the hero. */
  card: { lead: string; title: string; lines: string[] };
  chipsLabel: string;
  howLabel: string;
  /** One line under How it works. */
  howTitle: string;
  steps: Step[];
  examplesLabel: string;
  examplesTitle: string;
  banners: Banner[];
  footLine: string;
}

export const OCCASION_CHIPS: { id: OccasionId; label: string }[] = [
  { id: "christmas", label: "Christmas" },
  { id: "halloween", label: "Halloween" },
];

export const COPY: Record<Mood, SiteCopy> = {
  wish: {
    headline: "Video greeting cards for every occasion.",
    sub: "Write a few words, add a short clip, and seal it in an envelope. Free, no account, and it disappears after seven days.",
    primary: "Create a card",
    secondary: "See how it works",
    card: { lead: "For Mia", title: "Merry Christmas", lines: ["May your days be merry", "and your nights be bright."] },
    chipsLabel: "Browse by occasion",
    howLabel: "How it works",
    howTitle: "Four steps, about a minute.",
    steps: [
      { title: "Who it is for", body: "Type their name and pick the occasion." },
      { title: "Write your words", body: "An opening line and the message they keep. We suggest one, and every word is yours to change." },
      { title: "Preview it privately", body: "Watch the whole card exactly as they will. Nothing is sent until you say so." },
      { title: "Seal and send", body: "Copy the link or send it by email. It opens like a letter and disappears after seven days." },
    ],
    examplesLabel: "Examples",
    examplesTitle: "Two seasons, one little box.",
    banners: [
      {
        key: "b-christmas",
        occasion: "christmas",
        scene: "christmas",
        title: "Christmas",
        body: "A letter from a snowy cabin with a gift tucked inside. Unwrap it.",
        action: "Start a Christmas card",
      },
      {
        key: "b-halloween",
        occasion: "halloween",
        scene: "halloween",
        title: "Halloween",
        body: "Candy, costumes and a friendly ghost at the door. Knock three times.",
        action: "Start a Halloween card",
      },
    ],
    footLine: "Free. No account. Every card disappears seven days after it is sent.",
  },
  dread: {
    headline: "Greeting cards with a scare inside.",
    sub: "It opens like a kind greeting. Then the lights go out. It ends with what you really meant.",
    primary: "Plan the scare",
    secondary: "See how it works",
    card: { lead: "For Mia", title: "Merry Christmas", lines: ["He sees you when you're sleeping.", "Leave the door unlocked."] },
    chipsLabel: "Pick your occasion",
    howLabel: "How it works",
    howTitle: "Four steps. One wrong letter.",
    steps: [
      { title: "Pick your victim", body: "Their name and the occasion. A sweet message. Nothing about it looks wrong." },
      { title: "Hide the secret word", body: "The letter opens only for that word. Leave a clue. One wrong letter and the hand comes for them." },
      { title: "Rehearse the fright", body: "Try the wrong answer yourself first. Nobody sees it until you send it." },
      { title: "Hold to seal", body: "Hold the seal, copy the link, send it. The envelope looks innocent. It vanishes after seven days." },
    ],
    examplesLabel: "Examples",
    examplesTitle: "Two seasons. One box. No escape.",
    banners: [
      {
        key: "b-christmas",
        occasion: "christmas",
        scene: "christmas",
        title: "Christmas",
        body: "The lights are on, but nobody answers. Something waits in the box. Unwrap it.",
        action: "Wrap a scare",
      },
      {
        key: "b-halloween",
        occasion: "halloween",
        scene: "halloween",
        title: "Halloween",
        body: "The candles are lit. Someone is home. Knock three times.",
        action: "Haunt the doorstep",
      },
    ],
    footLine: "Free. No account. Every card disappears seven days after it is sent.",
  },
};

/**
 * The picture behind a banner. The occasion scenes are real photographs (`public/photo/landing/`, made by
 * `scripts/prepare-photos-landing.ts`, credits in `docs/attributions/landing.md`).
 */
export function bannerSrc(scene: BannerScene, mood: Mood): string {
  return `/photo/landing/ex-${scene}-${mood}.webp`;
}

/** Where each Creator link goes, carrying the mood and an optional occasion. */
export function createHref(mood: Mood, occasion?: OccasionId): string {
  const q = new URLSearchParams();
  if (mood === "dread") q.set("mood", "dread");
  if (occasion) q.set("occasion", occasion);
  const s = q.toString();
  return s ? `/create?${s}` : "/create";
}
