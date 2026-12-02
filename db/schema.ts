import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  real,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { SlotChoice, TextStyle } from "@/lib/cards/types";

/**
 * Data model (design.md, Data Models). Content columns never go in URLs or logs.
 * After expiry and cleanup, a card row keeps only token, publishedAt, expiryAt and status.
 */
export const cards = pgTable(
  "cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: varchar("token", { length: 43 }).notNull(),
    /** Client-generated id that makes publish retries idempotent. */
    publishRequestId: varchar("publish_request_id", { length: 64 }),
    recipientName: text("recipient_name"),
    occasion: varchar("occasion", { length: 32 }),
    customOccasion: text("custom_occasion"),
    openingText: text("opening_text"),
    finalMessage: text("final_message"),
    senderDisplayName: text("sender_display_name"),
    isAnonymous: boolean("is_anonymous").notNull().default(false),
    /** wish | dread (Requirement 31.6). Cards published before moods existed are dread. */
    mood: varchar("mood", { length: 8 }).notNull().default("dread"),
    /** Dread only (Requirement 45): the word the recipient spells on the spirit board, A to Z. */
    spiritWord: varchar("spirit_word", { length: 12 }),
    /** Dread only (Requirement 45): the Sender's clue shown on the spirit board. */
    spiritClue: varchar("spirit_clue", { length: 80 }),
    greetingSlot: jsonb("greeting_slot").$type<SlotChoice>(),
    scareSlot: jsonb("scare_slot").$type<SlotChoice>(),
    overlayTextStyle: jsonb("overlay_text_style").$type<TextStyle>(),
    finalMessageStyle: jsonb("final_message_style").$type<TextStyle>(),
    /** Audio gain (dB, <= 0) applied to the jumpscare in the shared player. */
    scareGainDb: real("scare_gain_db"),
    timedDurationMs: integer("timed_duration_ms"),
    status: varchar("status", { length: 16 }).notNull().default("published"), // published | purged
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    expiryAt: timestamp("expiry_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("cards_token_uq").on(t.token),
    uniqueIndex("cards_publish_request_uq").on(t.publishRequestId),
    index("cards_expiry_idx").on(t.expiryAt),
  ],
);

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id"),
    slot: varchar("slot", { length: 8 }).notNull(), // greeting | scare
    /** sha256 of the per-upload secret held only by the creator's browser. */
    uploadSecretHash: varchar("upload_secret_hash", { length: 64 }).notNull(),
    declaredMime: varchar("declared_mime", { length: 32 }),
    declaredBytes: integer("declared_bytes"),
    originalPathname: text("original_pathname").notNull(),
    processedPathname: text("processed_pathname"),
    status: varchar("status", { length: 16 }).notNull().default("uploading"), // uploading | processing | safe | rejected
    containerFormat: varchar("container_format", { length: 16 }),
    videoCodec: varchar("video_codec", { length: 16 }),
    audioCodec: varchar("audio_codec", { length: 16 }),
    width: integer("width"),
    height: integer("height"),
    durationMs: integer("duration_ms"),
    sizeBytes: integer("size_bytes"),
    hasAudio: boolean("has_audio").notNull().default(false),
    inputIntegratedLufs: real("input_integrated_lufs"),
    inputTruePeakDbtp: real("input_true_peak_dbtp"),
    inputShortTermMaxLufs: real("input_short_term_max_lufs"),
    integratedLufs: real("integrated_lufs"),
    truePeakDbtp: real("true_peak_dbtp"),
    shortTermMaxLufs: real("short_term_max_lufs"),
    appliedGainDb: real("applied_gain_db"),
    audioSilent: boolean("audio_silent").notNull().default(false),
    rejectionReason: text("rejection_reason"),
    processingAttempts: integer("processing_attempts").notNull().default(0),
    processingStartedAt: timestamp("processing_started_at", { withTimezone: true }),
    cleanupFailedAt: timestamp("cleanup_failed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    abandonedCutoffAt: timestamp("abandoned_cutoff_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("media_assets_card_idx").on(t.cardId), index("media_assets_abandoned_idx").on(t.abandonedCutoffAt)],
);

export const emailSends = pgTable(
  "email_sends",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id").notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 64 }).notNull(),
    recipientEmailHash: varchar("recipient_email_hash", { length: 64 }).notNull(),
    status: varchar("status", { length: 16 }).notNull(), // sending | accepted | failed
    provider: varchar("provider", { length: 16 }).notNull(), // mock | brevo
    providerMessageId: text("provider_message_id"),
    failureCode: varchar("failure_code", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("email_sends_idem_uq").on(t.cardId, t.idempotencyKey)],
);

export const rateLimitCounters = pgTable(
  "rate_limit_counters",
  {
    bucketKey: varchar("bucket_key", { length: 160 }).primaryKey(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [index("rate_limit_window_idx").on(t.windowStart)],
);

/** Anonymous demo view counter. Also the target of the daily keep-alive query. */
export const demoSessions = pgTable("demo_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Local development mailbox. Used only by the mock email adapter. Not real email. */
export const mockMailbox = pgTable("mock_mailbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  toEmail: text("to_email").notNull(),
  fromEmail: text("from_email").notNull(),
  subject: text("subject").notNull(),
  html: text("html").notNull(),
  text: text("text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CardRow = typeof cards.$inferSelect;
export type MediaAssetRow = typeof mediaAssets.$inferSelect;
