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
export type BannerScene = "christmas" | "halloween" | "congrats" | "grad";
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
  steps: Step[];
  examplesLabel: string;
  examplesTitle: string;
  banners: Banner[];
  footLine: string;
}

export const OCCASION_CHIPS: { id: OccasionId; label: string }[] = [
  { id: "christmas", label: "Christmas" },
  { id: "halloween", label: "Halloween" },
  { id: "congrats", label: "Congrats" },
  { id: "custom", label: "Something else" },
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
    steps: [
      { title: "Write your words", body: "Add their name and a message. We suggest one for each occasion, and every word is yours to change." },
      { title: "Add a clip", body: "Pick one of ours or upload a short video of your own. We check the sound so it is never too loud." },
      { title: "Preview it privately", body: "Watch the whole card exactly as they will. Nothing is sent until you say so." },
      { title: "Seal and send", body: "Copy the link or send it by email. It opens like a letter and disappears after seven days." },
    ],
    examplesLabel: "Examples",
    examplesTitle: "Something for every kind of celebration.",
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
      {
        key: "b-congrats",
        occasion: "congrats",
        scene: "congrats",
        title: "Congrats",
        body: "A new job, a new home, a big win. Pull the string.",
        action: "Start a congrats card",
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
    steps: [
      { title: "Write something sweet", body: "Their name and a warm message. Nothing about it looks wrong. That is the point." },
      { title: "Hide the scare", body: "Pick a jumpscare clip. We keep it loud enough to land and soft enough to be safe." },
      { title: "Rehearse the fright", body: "Watch the whole thing yourself first. Nobody sees it until you send it." },
      { title: "Seal it and wait", body: "Send the link. The envelope looks innocent. The card vanishes after seven days." },
    ],
    examplesLabel: "Examples",
    examplesTitle: "Something for every kind of victim.",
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
      {
        key: "b-congrats",
        occasion: "congrats",
        scene: "congrats",
        title: "Congrats",
        body: "Big news. Bigger fright. Pull the string.",
        action: "Scare the winner",
      },
    ],
    footLine: "Free. No account. Every card disappears seven days after it is sent.",
  },
};

/**
 * The picture behind a banner. The occasion scenes are real photographs (`public/photo/landing/`, made by
 * `scripts/prepare-photos-landing.ts`, credits in `docs/attributions/landing.md`); the older graduation
 * scene stays in `public/mood/scene/`.
 */
export function bannerSrc(scene: BannerScene, mood: Mood): string {
  return scene === "grad" ? `/mood/scene/ex-grad-${mood}.webp` : `/photo/landing/ex-${scene}-${mood}.webp`;
}

/** Where each Creator link goes, carrying the mood and an optional occasion. */
export function createHref(mood: Mood, occasion?: OccasionId): string {
  const q = new URLSearchParams();
  if (mood === "dread") q.set("mood", "dread");
  if (occasion) q.set("occasion", occasion);
  const s = q.toString();
  return s ? `/create?${s}` : "/create";
}
