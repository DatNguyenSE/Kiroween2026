CREATE TABLE "cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" varchar(43) NOT NULL,
	"publish_request_id" varchar(64),
	"recipient_name" text,
	"occasion" varchar(32),
	"custom_occasion" text,
	"opening_text" text,
	"final_message" text,
	"sender_display_name" text,
	"is_anonymous" boolean DEFAULT false NOT NULL,
	"greeting_slot" jsonb,
	"scare_slot" jsonb,
	"overlay_text_style" jsonb,
	"final_message_style" jsonb,
	"scare_gain_db" real,
	"timed_duration_ms" integer,
	"status" varchar(16) DEFAULT 'published' NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"expiry_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "demo_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_sends" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"card_id" uuid NOT NULL,
	"idempotency_key" varchar(64) NOT NULL,
	"recipient_email_hash" varchar(64) NOT NULL,
	"status" varchar(16) NOT NULL,
	"provider" varchar(16) NOT NULL,
	"provider_message_id" text,
	"failure_code" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"card_id" uuid,
	"slot" varchar(8) NOT NULL,
	"upload_secret_hash" varchar(64) NOT NULL,
	"declared_mime" varchar(32),
	"declared_bytes" integer,
	"original_pathname" text NOT NULL,
	"processed_pathname" text,
	"status" varchar(16) DEFAULT 'uploading' NOT NULL,
	"container_format" varchar(16),
	"video_codec" varchar(16),
	"audio_codec" varchar(16),
	"width" integer,
	"height" integer,
	"duration_ms" integer,
	"size_bytes" integer,
	"has_audio" boolean DEFAULT false NOT NULL,
	"input_integrated_lufs" real,
	"input_true_peak_dbtp" real,
	"input_short_term_max_lufs" real,
	"integrated_lufs" real,
	"true_peak_dbtp" real,
	"short_term_max_lufs" real,
	"applied_gain_db" real,
	"audio_silent" boolean DEFAULT false NOT NULL,
	"rejection_reason" text,
	"processing_attempts" integer DEFAULT 0 NOT NULL,
	"cleanup_failed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"abandoned_cutoff_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mock_mailbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"to_email" text NOT NULL,
	"from_email" text NOT NULL,
	"subject" text NOT NULL,
	"html" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit_counters" (
	"bucket_key" varchar(160) PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "cards_token_uq" ON "cards" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "cards_publish_request_uq" ON "cards" USING btree ("publish_request_id");--> statement-breakpoint
CREATE INDEX "cards_expiry_idx" ON "cards" USING btree ("expiry_at");--> statement-breakpoint
CREATE UNIQUE INDEX "email_sends_idem_uq" ON "email_sends" USING btree ("card_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "media_assets_card_idx" ON "media_assets" USING btree ("card_id");--> statement-breakpoint
CREATE INDEX "media_assets_abandoned_idx" ON "media_assets" USING btree ("abandoned_cutoff_at");--> statement-breakpoint
CREATE INDEX "rate_limit_window_idx" ON "rate_limit_counters" USING btree ("window_start");