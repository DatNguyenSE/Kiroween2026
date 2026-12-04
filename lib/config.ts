/**
 * Single source of limits and thresholds (Requirement 23.1).
 * Values are product decisions recorded in design.md; change them here only.
 */
export const LIMITS = {
  /** Max bytes per uploaded clip. Below the Supabase Free 50 MB object cap. */
  maxUploadBytes: 25 * 1024 * 1024,
  /** Greeting + transition + jumpscare must not exceed this (Requirement 6). */
  maxTimedDurationMs: 30_000,
  /** The transition is overlaid on the greeting tail, so it adds no time. */
  transitionAddedMs: 0,
  /** Length of the mood-change overlay at the end of the greeting. */
  transitionOverlayMs: 1_200,
  /** Card lifetime after publishing: exactly seven days. */
  cardLifetimeMs: 7 * 24 * 60 * 60 * 1000,
  /** Unattached uploads older than this are deleted by cleanup. */
  abandonedUploadMs: 24 * 60 * 60 * 1000,
  /** Duplicate email sends within this window are not re-sent. */
  emailIdempotencyWindowMs: 10 * 60 * 1000,
  /** Signed read URL lifetime for private media. */
  signedReadTtlSeconds: 10 * 60,
} as const;

export const TEXT_LIMITS = {
  recipientName: 60,
  senderName: 60,
  customOccasion: 40,
  openingText: 140,
  finalMessage: 600,
} as const;

/** Digital signal limits (Requirement 13). See docs/TEMPLATES.md. */
export const AUDIO = {
  /** Absolute true-peak cap for every clip, even when the partner is silent. */
  peakCapDbtp: -1.5,
  /** Max short-term (3 s window) loudness for every clip. */
  shortTermLimitLufs: -14,
  /** Max momentary (400 ms window) loudness for the jumpscare: catches sudden spikes. */
  scareMomentaryLimitLufs: -10,
  /** Jumpscare integrated loudness may be at most greeting + this offset. */
  scareOverGreetingOffsetLu: 0,
  /** Integrated loudness at or below this is treated as silence. */
  silenceThresholdLufs: -60,
  /** Small safety margin used when computing gain reductions. */
  marginDb: 0.5,
} as const;

/** Allowed container/codec pairs (Requirement 11, 12). */
export const ALLOWED_FORMATS = [
  { container: "mp4", label: "MP4 (H.264 video, AAC audio)", video: ["h264"], audio: ["aac"], ext: ".mp4", mime: "video/mp4" },
  { container: "webm", label: "WebM (VP9 or AV1 video, Opus audio)", video: ["vp9", "av1"], audio: ["opus"], ext: ".webm", mime: "video/webm" },
] as const;

export const ALLOWED_UPLOAD_MIME = ["video/mp4", "video/webm"] as const;

export const RATE_LIMITS = {
  uploadSignPerClientPerHour: 20,
  publishPerClientPerHour: 20,
  emailPerCardPerDay: 5,
  emailPerClientPerHour: 10,
  /** Global daily cap kept below the Brevo Free 300/day quota. */
  emailGlobalPerDay: 250,
} as const;

/**
 * The landing page spider and the Unmasking (Requirement 30, design.md "Wish and Dread Moods").
 * Times are milliseconds after the thread snaps. Safe for client bundles.
 */
export const SPIDER = {
  /** Resting thread length below the top edge. */
  threadPx: 132,
  /** A release past this pull distance unmasks the site (30.5). */
  pullThresholdPx: 150,
  /** Pulls stop stretching here. */
  maxPullPx: 260,
  /** Moves shorter than this count as a click, which also unmasks (30.6). */
  clickSlopPx: 6,
  /** Everything holds still for a beat after the snap. */
  freezeMs: 150,
  /** The spider falls for this long, then lands. */
  fallMs: 400,
  /** The colour wash spreads from the landing point for this long. */
  washMs: 1_400,
  /** "& Dread" drips into the logo for this long once the wash reaches it. */
  logoDripMs: 700,
  /** The Dread page becomes usable at this time; the visitor stays on `/`. Must stay within 3 s (30.10). */
  settleMs: 2_800,
  /** Reduced motion: a plain crossfade of this length (30.9). */
  reducedFadeMs: 600,
  sound: "/sfx/unmask.m4a",
} as const;

/** The Ritual between the greeting and the ending (Requirement 41). */
export const RITUAL = {
  /** Show the hint when the recipient has not acted for this long. */
  hintAfterMs: 4000,
  /** Wish: the reward after the gesture. Counted in the Timed_Duration. */
  rewardMs: 2500,
  /** Dread: the fake-out after the first gesture. Counted in the Timed_Duration. */
  fakeoutMs: 1500,
  /** Halloween: knocks needed to open the door. */
  knocks: 3,
  /** Drag distance in px that completes a tear or a pull when the pointer is released. */
  dragThresholdPx: 90,
} as const;

/** The Dread spirit board and the Hand_Scare (Requirements 45 to 47). Safe for client bundles. */
export const SPIRIT = {
  /** Resting the planchette on a letter this long selects it. */
  dwellMs: 700,
  /** The possessed planchette drifts toward a wrong letter about this often. */
  driftEveryMs: 4500,
  /** Silence after a wrong letter, before the Hand_Scare. */
  silenceBeforeScareMs: 1000,
  /** The word spelled right: the letter with the final message covers the box this long, then vanishes and
   *  the head is there (team decision 2026-12-04: 3.5 s, enough to read a short final message). */
  tooEasyHoldMs: 3500,
  /** Secret word length after normalizing (A to Z only). */
  wordMinLetters: 3,
  wordMaxLetters: 12,
  /** Max characters of the Sender's clue. */
  clueMaxChars: 80,
  /** Used when the word is blank and the sender name does not give 3 to 12 letters. */
  fallbackWord: "BOO",
  clueFromSender: "Spell the name of the one who sent this.",
  clueDefault: "The spirits want a word.",
  /** Wrong letters allowed on the box lid board; the last one brings the Hand_Scare (51.5). No visible indicator. */
  lives: 3,
} as const;

/**
 * The gift box that replaces the envelope (Requirements 49 to 51). Safe for client bundles.
 * Light values drive the `--box-light` CSS variable on the Player root (0 dark to 1 bright).
 */
export const BOX = {
  /** Street-light tone before any interaction, the same in both moods (49.5). */
  startLight: 0.55,
  /** Dread: light after the 1st, 2nd and 3rd wrong letter (51.6 to 51.8). */
  missLight: [0.35, 0.15, 0.03],
  /** Wish: light when the lid lifts (50.2). */
  openLight: 1,
  /** Dread: the locked lid shudders and the view moves onto it this long (51.1). */
  lockedMs: 1200,
  /** Wish: the occasion surprise shows this long before the final card (50.4). */
  wishSurpriseMs: 2500,
  /** Carton Wish (team decision 2026-12-04): the box opens, then 3, 2, 1 over the open box, the room a
   *  little darker at each number, then the letter with the light back, held before the final card. */
  /** From "Open the gift" to the 3 (team decision 2026-12-04: 2 s). */
  wishOpenMs: 2000,
  wishCountStepMs: 900,
  /** After the 1, the dark holds this long before the letter. */
  wishBeforeLetterMs: 2000,
  wishLetterMs: 4500,
} as const;

/** The haunted Dread Creator (Requirement 43). Safe for client bundles. */
export const CREATOR = {
  /** Hold_To_Seal: press and hold the publish control this long to seal (43.1). */
  holdToSealMs: 1200,
  /** After "Keep holding to seal", one more click within this window publishes (43.3). */
  sealConfirmMs: 3000,
} as const;

export function isDemoEnabled(): boolean {
  return (process.env.DEMO_ENABLED ?? "true").trim().toLowerCase() !== "false";
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/** Test-only endpoints and clock file are never active in production. */
export function testHooksEnabled(): boolean {
  return !isProduction() && process.env.E2E_TEST_HOOKS === "1";
}

export function appBaseUrl(fallbackOrigin?: string): string {
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  // Never build email links from the request Host header in production.
  if (isProduction()) throw new Error("APP_BASE_URL is required in production.");
  return (fallbackOrigin ?? "http://localhost:3000").replace(/\/$/, "");
}
