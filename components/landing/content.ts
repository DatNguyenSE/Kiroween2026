import type { Mood, OccasionId } from "@/lib/cards/types";

/**
 * Words for the landing page in each mood (Requirement 30). Both scenes render the same structure
 * from this, so every section sits in the same place when the wash turns one into the other.
 */
export interface Step {
  title: string;
  body: string;
}
export interface Banner {
  key: string;
  occasion: OccasionId;
  title: string;
  body: string;
  action: string;
  card: { lead: string; title: string; lines: string[] };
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
  { id: "birthday", label: "Birthday" },
  { id: "anniversary", label: "Anniversary" },
  { id: "graduation", label: "Graduation" },
  { id: "ceremony", label: "Ceremony" },
  { id: "job-offer", label: "Job offer" },
  { id: "halloween", label: "Halloween" },
  { id: "custom", label: "Something else" },
];

export const COPY: Record<Mood, SiteCopy> = {
  wish: {
    headline: "Video greeting cards for every occasion.",
    sub: "Write a few words, add a short clip, and seal it in an envelope. Free, no account, and it disappears after seven days.",
    primary: "Create a card",
    secondary: "See how it works",
    card: { lead: "Five years of us", title: "Happy Anniversary", lines: ["Still my favourite person", "to do nothing with."] },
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
        key: "b1",
        occasion: "anniversary",
        title: "Anniversaries",
        body: "A clip of the two of you, then the words you mean most.",
        action: "Start an anniversary card",
        card: { lead: "Sam & Alex", title: "Five Years", lines: ["Thank you for every", "ordinary Tuesday."] },
      },
      {
        key: "b2",
        occasion: "birthday",
        title: "Birthdays",
        body: "Confetti first, kind words last.",
        action: "Start a birthday card",
        card: { lead: "For Mia", title: "Hooray!", lines: ["Thirty looks good", "on you."] },
      },
      {
        key: "b3",
        occasion: "graduation",
        title: "Graduations",
        body: "Cheer them across the stage, wherever you are.",
        action: "Start a graduation card",
        card: { lead: "Class of 2026", title: "You Did It", lines: ["The future is lucky", "to have you."] },
      },
    ],
    footLine: "Free. No account. Every card disappears seven days after it is sent.",
  },
  dread: {
    headline: "Greeting cards with a scare inside.",
    sub: "It opens like a kind greeting. Then the lights go out. It ends with what you really meant.",
    primary: "Plan the scare",
    secondary: "See how it works",
    card: { lead: "Five years of us", title: "Happy Anniversary", lines: ["Till death do us part.", "Soon, perhaps."] },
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
        key: "b1",
        occasion: "anniversary",
        title: "Anniversaries",
        body: "Five years together. One tiny heart attack.",
        action: "Scare your sweetheart",
        card: { lead: "Sam & Alex", title: "Five Years", lines: ["I would die for you.", "Shall we test it?"] },
      },
      {
        key: "b2",
        occasion: "birthday",
        title: "Birthdays",
        body: "Blow out the candles. Then the lights.",
        action: "Scare the birthday girl",
        card: { lead: "For Mia", title: "Surprise", lines: ["Thirty looks good", "on you. For now."] },
      },
      {
        key: "b3",
        occasion: "graduation",
        title: "Graduations",
        body: "Walk the stage. Look behind you.",
        action: "Scare the graduate",
        card: { lead: "Class of 2026", title: "Rest In Peace", lines: ["Your student life,", "that is."] },
      },
    ],
    footLine: "Free. No account. Every card disappears seven days after it is sent.",
  },
};

/** Where each Creator link goes, carrying the mood and an optional occasion. */
export function createHref(mood: Mood, occasion?: OccasionId): string {
  const q = new URLSearchParams();
  if (mood === "dread") q.set("mood", "dread");
  if (occasion) q.set("occasion", occasion);
  const s = q.toString();
  return s ? `/create?${s}` : "/create";
}
