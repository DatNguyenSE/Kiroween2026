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

/** Cinematic backdrop on `/`, `/create` and `/demo` (Requirement 29). Safe for client bundles. */
export const BACKDROP = {
  video: "/backdrop/intro.mp4",
  stills: {
    start: "/backdrop/frame-start.webp",
    held: "/backdrop/frame-held.webp",
    end: "/backdrop/frame-end.webp",
  },
  /** The intro plays from 0 s to here, then the video pauses. */
  introEndSeconds: 2.15,
  /**
   * Where to seek to show the held frame directly. The video runs at 30 fps, so the
   * first frame at or after 2.15 s starts at 2.1667 s; seeking slightly past it shows
   * exactly that frame, the same one the intro pauses on.
   */
  heldSeekSeconds: 2.17,
  /** If the outro has not ended after this long, the share section is shown anyway. */
  outroTimeoutMs: 9_000,
  /**
   * Routes that show the backdrop. `/c/[token]` is deliberately absent (Requirement 29.4), and so is
   * `/`, whose letter choice replaced the intro gate.
   */
  routes: ["/create", "/demo"],
  /** Flash limit for the video (Requirement 5.7, 29.12). */
  maxFlashesPerSecond: 3,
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
