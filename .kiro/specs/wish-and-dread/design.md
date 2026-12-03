# Design Document: Wish & Dread

## Overview

Wish & Dread is a Next.js (TypeScript) App Router application deployed on Vercel's Hobby (free) tier. It has three public surfaces — the Creator, the Recipient_View, and the Judge_Demo — all accountless, plus server routes for upload, publish, media processing, email, and cleanup. This design satisfies every numbered requirement in `requirements.md` and resolves the reversible decisions in A1–A18 against currently verified free-tier limits (criterion 14.3).

The guiding constraint is cost: zero paid dependencies (28.1, 23.6), fitting inside documented free quotas, with every size/time/rate limit traced to a verified source.

## Verified Free-Tier Limits (Requirement 14.3)

All figures below were verified on **2026-11-27** against the cited official documentation. This table is the source of truth; it will be copied into `docs/DEPLOYMENT.md` verbatim.

| Area | Limit | Value | Source | Verified |
|---|---|---|---|---|
| Hosting — Vercel Function request body | Hobby, standard path | 4.5 MB (20 MiB beta path requires Fluid + Performance memory, Pro/Enterprise only) | [Vercel Functions Limits](https://vercel.com/docs/functions/limitations) | 2026-11-27 |
| Hosting — Vercel Function response body | Hobby | 4.5 MB (except streamed responses) | [Vercel Functions Limits](https://vercel.com/docs/functions/limitations) | 2026-11-27 |
| Hosting — Vercel Function duration | Hobby | 300 s default and maximum | [Vercel Functions Limits](https://vercel.com/docs/functions/limitations) | 2026-11-27 |
| Hosting — Vercel Function memory | Hobby | 2 GB / 1 vCPU | [Vercel Functions Limits](https://vercel.com/docs/functions/limitations) | 2026-11-27 |
| Hosting — Vercel Function bundle size (uncompressed) | Hobby | 250 MB (Large Functions beta up to 5 GB, requires Fluid + Active CPU, opt-in) | [Vercel Functions Limits](https://vercel.com/docs/functions/limitations) | 2026-11-27 |
| Hosting — Fast Data Transfer (bandwidth) | Hobby | First 100 GB/month included | [Vercel Hobby Plan](https://vercel.com/docs/plans/hobby) | 2026-11-27 |
| Cron scheduling | Hobby | Once per day only; precision ±59 min | [Cron Jobs Usage & Pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing) | 2026-11-27 |
| Storage — Vercel Blob (alternative, not selected) | Hobby | 1 GB storage/month, first 10,000 Simple Ops, first 2,000 Advanced Ops, first 10 GB data transfer included; client uploads bypass the 4.5 MB body limit and incur no transfer charge; max blob size 5 TB; private blobs served via signed-SDK route, not public URL | [Vercel Blob Pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing), [Client Uploads](https://vercel.com/docs/vercel-blob/client-upload), [Private Storage](https://vercel.com/docs/vercel-blob/private-storage) | 2026-11-27 |
| Storage — Cloudflare R2 (alternative, not selected) | Free | 10 GB-month storage, 1M Class A ops/month, 10M Class B ops/month, egress free; requires a payment method on file to activate even for free-tier usage | [R2 Pricing](https://developers.cloudflare.com/r2/pricing/), community reports of mandatory card-on-file | 2026-11-27 |
| Storage — Supabase Storage (selected) | Free | 1 GB total file storage, 50 MB max object size (global limit on Free, cannot be raised without Pro), 5 GB egress + 5 GB cached egress/month shared with the database, signed upload URLs via `createSignedUploadUrl`/`uploadToSignedUrl`, signed read URLs via `createSignedUrl`, project limited to 2 active Free projects, **project pauses after 1 week of inactivity** | [Supabase Pricing](https://supabase.com/pricing), [Storage upload limits](https://supabase.com/docs/guides/storage/uploads/file-limits), [Presigned uploads](https://supabase.com/docs/guides/storage/uploads/standard-uploads) | 2026-11-27 |
| Database — Supabase Postgres free (selected) | Free | 500 MB database storage/project, 500 MB RAM shared CPU, 5 GB egress + 5 GB cached egress/month (shared with Storage), unlimited API requests, 2 active Free projects per account (paused projects don't count), **project pauses after 1 week of inactivity** (restorable for up to 1 year), connect via Supavisor pooler (`:6543` transaction mode for serverless, `:5432` session mode) or direct connection (`:5432`, IPv6 only on Free) for migrations | [Supabase Pricing](https://supabase.com/pricing), [Database-only project cost FAQ](https://supabase.com/kb/faqs/platform/database-only-cost), [Connecting to Postgres](https://supabase.com/docs/guides/database/connecting-to-postgres), [Org-based billing](https://supabase.com/docs/guides/platform/org-based-billing) | 2026-11-27 |
| Email — Brevo Free | Free | 300 emails/day (resets daily, no rollover); domain/sender authentication (SPF+DKIM) required since Feb 2024 for Gmail/Yahoo/Microsoft inboxes; free-email domains (gmail.com etc.) cannot be authenticated as a sender domain | [Brevo Free plan limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan), [Gmail/Yahoo/Microsoft sender requirements](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders) | 2026-11-27 |
| Media processing — ffmpeg-static bundle | n/a | `ffmpeg-static@5.3.0` npm wrapper is ~48 KB; it downloads one platform binary at install time (Linux x64 build measured at ~79.8 MB); `ffprobe-static@3.1.0` ships pre-bundled binaries for all platforms simultaneously (~351 MB unpacked across all platforms, but only the Linux x64 ffprobe binary — a few MB — is needed at runtime) | npm registry metadata (`registry.npmjs.org`), GitHub releases for `eugeneware/ffmpeg-static` | 2026-11-27 |

**Decision implication:** a single ffmpeg + ffprobe Linux x64 binary pair (~85–90 MB total) plus the Next.js server bundle fits well inside the 250 MB Hobby function bundle limit (14.2, 14.4), provided `ffprobe-static`'s non-Linux platform binaries are excluded from the deployed bundle via `outputFileTracingExcludes` (see Media Processing Pipeline). The 300 s Hobby duration limit and 2 GB memory are sufficient for a ≤25 MB, ≤30 s clip pair (A7), confirmed by local timing in Testing Strategy. Request bodies are bypassed entirely via client-side direct-to-storage uploads (11.3), so the 4.5 MB Vercel body limit never constrains `Max_Upload_Bytes`.

## Chosen Stack and Reversible Decisions (resolves A1–A18)

| Decision | Choice | Rationale | Reversal cost |
|---|---|---|---|
| A1 Hosting | Vercel Hobby, Next.js 16 (App Router), TypeScript | Zero-cost, fits all measured limits above | Medium — re-host on another Node PaaS |
| A2 Storage | **Supabase Storage**, private bucket, client uploads via `createSignedUploadUrl` + `uploadToSignedUrl`, reads via server-issued `createSignedUrl` | One vendor for database + storage (simpler ops, one dashboard, one pause risk to monitor instead of two), 1 GB free storage comfortably covers a handful of concurrent 7-day-lived cards at 25 MB each, 50 MB per-object cap on Free comfortably exceeds `Max_Upload_Bytes` (25 MB) with room for container overhead (15.3) | Medium — swap adapter for Vercel Blob/R2 behind the existing `StorageAdapter` interface |
| A3 Database | **Supabase Postgres (Free)** with **Drizzle ORM** for schema + migrations, accessed through the Supavisor transaction pooler (`DATABASE_URL`, `prepare: false`) and a direct connection (`DIRECT_URL`) for `drizzle-kit` migrations | Same account/project as Storage (one vendor, A2), free 500 MB comfortably exceeds this workload's size, Drizzle migrations are plain SQL and apply cleanly from empty (23.4) | Medium — Drizzle dialect swap or `pg_dump`/restore to another Postgres host |
| A4 Rate-limit/idempotency store | Postgres tables (`rate_limit_counters`, `idempotency_keys`) via Drizzle, no separate KV service | Avoids a second free-tier dependency; row-level atomic `UPDATE ... RETURNING` is sufficient at hackathon scale | Low — swap to Upstash Redis later if needed |
| A5 Media processing location | **Size-bounded Vercel serverless function** (`app/api/media/process/route.ts`, Node runtime, `maxDuration: 300`) running `ffmpeg-static`/`ffprobe-static`, with a **local/CI fallback script** (`scripts/process-media.ts`) for development and for template verification | Fits bundle/time/memory limits verified above; same code path runs locally with zero credentials | Medium — move to a separate worker (e.g., a queue + dedicated runner) if clip sizes grow |
| A6 Allowed_Formats | MP4 (H.264/AAC) and WebM (VP9 or AV1/Opus), per requirement 11.2 | Playable on iOS Safari (MP4/H.264) and Android Chrome (WebM/VP9) | Low |
| A7 Max_Upload_Bytes | 25 MB per clip | Keeps two clips + overhead well under the 250 MB function bundle, under Supabase Storage's 50 MB per-object cap on Free, and inside the 1 GB free storage quota for many concurrent cards | Low — raise if storage usage allows, capped by the 50 MB Free object limit |
| A8 Audio thresholds | Peak_Cap -1.5 dBTP; Short_Term_Limit -14 LUFS (short-term, 3 s window); Scare_Clip integrated loudness ≤ Greeting_Clip integrated + 0 LU; Greeting target ≈ -23 LUFS integrated | Matches broadcast-safe conventions (EBU R128-style), verified against the Loud_Fixture in Testing Strategy | Low |
| A9 Enforcement-failure fallback | Strip audio, mark clip `audio_silent = true` | Matches 13.5 option A, simplest safe default | Low |
| A10 Email provider | **Brevo** (transactional API) behind `EmailAdapter` interface; **mock adapter is the default** in development and whenever `BREVO_API_KEY` is unset | 300/day free fits far above projected judge/demo traffic; mock keeps local dev credential-free (20.10) | Low — swap to another ESP behind the same interface |
| A11 Fonts | **Nosifer** (horror display, titles/Overlay_Text presets) + **Atkinson Hyperlegible** (readable UI/editor/email/controls/errors) | Both OFL-1.1, bundled and self-hosted (no external font CDN call), legible at small sizes for Atkinson Hyperlegible, high-horror-impact for Nosifer | Low — both are drop-in OFL web fonts |
| A12 Bundled clip pair | **Original clips generated with FFmpeg `lavfi` sources** (procedural color/noise/vignette generators) + code-generated title cards, no stock footage | Fully original, zero licensing risk, deterministic and reproducible from a script (24.2) | Low |
| A13 Abandoned-upload age | 24 hours | Per A13 default | Low |
| A14 Email idempotency window | 10 minutes per Card + recipient | Per A14 default | Low |
| A15 Expired-card metadata retention | Token, publish timestamp, Expiry_Time, expired flag; retained indefinitely | Per A15 default, no PII in retained row | Low |
| A16 Judge_Demo switch | `DEMO_ENABLED` env var, default `"true"` | Per A16 default | Low |
| A17 Time source | `Clock` abstraction (`lib/clock.ts`), `CLOCK_OVERRIDE_ISO` env var read only outside `NODE_ENV=production` | Per A17 default, testable per 16.4 | Low |
| A18 Free-project pause mitigation | Daily cron performs a real database read before its cleanup sweep; team manually confirms/resumes the project before judging | Lowers but does not eliminate the pause risk on Supabase Free (see below) | Low — upgrade to Supabase Pro ($25/mo, never paused) if the risk becomes unacceptable |

Local dev works with **zero credentials** (requirement 23, 20.10): `vercel dev`/`next dev` with a local filesystem `StorageAdapter` (writes under `.local-storage/`), **PGlite** (in-process Postgres-compatible WASM database, file-backed under `.local-db/`) behind the same Drizzle schema, and the **mock `EmailAdapter`** writing to a `Mock_Mailbox` page at `/dev/mailbox` labeled "Local mock, not real email" (20.3). Neither the Supabase project nor its service role key is required to run or test locally.

### Supabase free-plan pause risk and mitigation (A18)

Free Supabase projects pause after roughly 1 week with no activity, and the account is capped at 2 active Free projects; a paused project is restorable from the dashboard for up to a year but is **not reachable by the deployed App** until someone manually resumes it ([Supabase Pricing](https://supabase.com/pricing), [Database-only project cost FAQ](https://supabase.com/kb/faqs/platform/database-only-cost)). This is a real risk for a judged demo: if no one touches the app between submission and judging, the project can pause and the Judge_Demo link can go dark.

**Mitigation:** the existing daily Vercel Cron (`/api/cron/cleanup`, A1/A13/A16) already runs once a day; it is extended to perform one real `SELECT`-class query against `demo_sessions` (not just a health-check endpoint) as its first step, before the expiry/cleanup sweep, so every day produces genuine database activity. Community reports of scheduled pings still triggering a pause warning despite daily successful calls show this reduces but does not eliminate the risk ([Supabase discussion #53090](https://github.com/orgs/supabase/discussions/53090)). `docs/DEPLOYMENT.md` documents this residual risk and instructs the team to confirm the project shows as active in the Supabase dashboard on the morning judging begins, and to resume it manually (one click, no data loss within the 1-year window) if it has paused.

### Team inputs needed before deployment (Requirement 23.7, 23.8)

These are the real-world accounts and values the team must provide; the App cannot create them itself:

- **Supabase account and project**: sign in at supabase.com, create one Free-plan project (counts against the 2-active-project limit), and record the project ref, region, and database password.
- From that project's **Connect** dialog: the **Transaction pooler** string (`DATABASE_URL`), the **Direct connection** string (`DIRECT_URL`, used only for migrations), the project URL (`SUPABASE_URL`), and the **service role key** (`SUPABASE_SERVICE_ROLE_KEY`, from Project Settings → API — never the anon/publishable key).
- A private Storage bucket created in that same project for uploaded clips (global file size limit left at or below 50 MB, matching the Free plan's ceiling).
- Brevo account, API key, and a verified sender domain if real email delivery is to be demonstrated (unchanged from the prior draft).
- A `CRON_SECRET` value generated by the team and set identically in Vercel's environment variables and the cron configuration.
- Vercel project environment variables set for all entries in `.env.example`, and confirmation that the Supabase project is active (not paused) on the morning judging begins.

## Architecture

```mermaid
flowchart TB
    subgraph Client["Browser (Creator / Recipient / Judge)"]
        UI[Next.js Client Components]
    end

    subgraph Edge["Vercel Hobby — Next.js App Router"]
        API_Upload["/api/uploads/sign\n(signed URL issuance)"]
        API_Publish["/api/cards\n(publish, validate)"]
        API_Card["/api/cards/[token]\n(fetch, media stream)"]
        API_Email["/api/cards/[token]/email\n(send invite)"]
        API_Process["/api/media/process\n(ffmpeg/ffprobe function)"]
        API_Cleanup["/api/cron/cleanup\n(secret-gated cron)"]
        Demo["/demo\n(Judge_Demo route)"]
        MockMail["/dev/mailbox\n(dev-only Mock_Mailbox UI)"]
    end

    subgraph Data["Supabase Postgres (Free, via Supavisor pooler)"]
        DB[(cards, media_assets,\nemail_sends, rate_limits,\nidempotency_keys)]
    end

    subgraph Storage["Supabase Storage (private bucket)"]
        ObjStore[(Uploads: greeting/scare\nvideo objects)]
    end

    subgraph ThirdParty["External"]
        BrevoAPI[Brevo Transactional API]
    end

    UI -- "1 presign request" --> API_Upload
    API_Upload -- "2 signed upload URL + token" --> UI
    UI -- "3 direct PUT (browser to Storage)" --> ObjStore
    UI -- "4 notify upload complete" --> API_Process
    API_Process -- "ffprobe/ffmpeg validate+normalize" --> ObjStore
    API_Process -- "atomic update: duration, LUFS, safe flag" --> DB
    UI -- "5 publish" --> API_Publish
    API_Publish -- "verify Safe_Media, compute duration" --> DB
    UI -- "6 open Card_Link" --> API_Card
    API_Card -- "check exists + not expired" --> DB
    API_Card -- "stream signed media" --> ObjStore
    UI -- "7 send by email" --> API_Email
    API_Email -- "idempotency + rate check" --> DB
    API_Email -- "send" --> BrevoAPI
    Cron["Vercel Cron\n(daily, Hobby limit)"] -- "secret header" --> API_Cleanup
    API_Cleanup -- "delete expired/abandoned objects" --> ObjStore
    API_Cleanup -- "update rows" --> DB
```

## Actor Flows

### Creator (Sender) flow

```mermaid
sequenceDiagram
    actor Sender
    participant Creator as Creator (client)
    participant API as App server
    participant ObjStore as Supabase Storage
    participant DB as Supabase Postgres

    Sender->>Creator: Enter name, occasion, text (Req 1)
    Sender->>Creator: Choose Template or Upload per Slot (Req 2)
    opt Upload chosen
        Creator->>API: POST /api/uploads/sign (Max_Upload_Bytes, Allowed_Formats)
        API->>ObjStore: createSignedUploadUrl(pathname)
        API-->>Creator: signed upload URL + token
        Creator->>ObjStore: uploadToSignedUrl / PUT file directly (progress %) (Req 11.3, 11.5)
        Creator->>API: notify upload complete
        API->>API: ffprobe + ffmpeg validate, measure, normalize (Req 12, 13)
        API->>DB: atomic update: Safe_Media + duration + LUFS (Req 14.6)
    end
    Sender->>Creator: Style/position Overlay_Text (Req 3)
    Sender->>Creator: Run Jumpscare / Full Preview (Req 4)
    Creator->>Creator: Render Player locally, no email, no Card_Link (Req 4.3)
    Sender->>Creator: Publish
    Creator->>API: POST /api/cards
    API->>DB: verify Safe_Media on both Slots, compute Timed_Duration server-side (Req 6)
    API-->>Creator: Card_Link (opaque token, 128-bit) (Req 15.1)
    Sender->>Creator: Copy Link or Send by Email (Req 7)
    opt Send by Email
        Creator->>API: POST /api/cards/{token}/email
        API->>DB: check idempotency key + rate limits (Req 20.6, 20.7, 21)
        API->>API: render fixed template, escape values (Req 19)
        API-->>Creator: accepted/failed status
    end
```

### Recipient flow

```mermaid
sequenceDiagram
    actor Recipient
    participant View as Recipient_View (client)
    participant API as App server
    participant ObjStore as Supabase Storage

    Recipient->>View: Open Card_Link
    View->>API: GET /api/cards/{token}
    API->>API: check exists + not expired (Req 16.2); indistinguishable 404 for bad/unknown token (Req 15.6)
    API-->>View: twist-free metadata, Sealed_Letter content (Req 8.1, 8.2)
    Recipient->>View: Activate "Open Letter"
    View->>API: request signed media URLs
    API->>ObjStore: createSignedUrl(pathname, ttl) for Safe_Media only (Req 12.6, 15.4)
    View->>Recipient: Greeting_Clip + Overlay_Text (sound off) (Req 9.1)
    View->>View: auto-transition to Scare_Clip (Req 5.1)
    View->>Recipient: Final_Card (untimed) (Req 5.4, 5.5)
    Recipient->>View: "Prank someone else"
    View->>View: open Creator (Req 10.5)
```

### Judge demo flow

```mermaid
sequenceDiagram
    actor Judge
    participant Demo as /demo route
    participant Player as Shared Player

    Judge->>Demo: Visit /demo
    Demo->>Demo: check DEMO_ENABLED (Req 18.5, 18.6)
    Demo->>Player: load bundled Template + sample greeting text (Req 18.2, 18.3)
    Judge->>Player: Open Letter -> Greeting -> Scare -> Final_Card
    Note over Demo,Player: No Card_Link persisted, no Expiry_Time applies (Req 18.3, 18.4)
```

## Card Lifecycle State Diagram

```mermaid
stateDiagram-v2
    [*] --> draft: Sender starts Creator session (unsaved, client-only)
    draft --> processing: Upload submitted to a Slot (Req 11, 14)
    processing --> draft: Media_Pipeline finishes (Safe_Media or silent fallback) (Req 13.5, 14.6)
    processing --> processing: retry after upload/processing failure (Req 11.7, 14.7)
    draft --> published: Sender publishes valid Card (Req 7.1, 6.2)
    published --> published: email attempt (success or failure, Card unchanged) (Req 7.6, 20.4, 20.5)
    published --> expired: now >= Expiry_Time (Req 16.1, 16.2)
    expired --> purged: Cleanup_Job deletes media, keeps token/timestamps/flag (Req 17.1, 16.5)
    purged --> [*]

    note right of processing
        Partial failure leaves Slot
        retryable, no partial file
        served (Req 14.7)
    end note
    note right of expired
        Media and metadata requests
        refused independent of
        Cleanup_Job run (Req 16.2)
    end note
```

Email attempts are modeled as a transition that loops on `published` (Requirement 7.6: a failed email attempt leaves the Card and Copy Link intact). The `draft` state is client-side only until the first successful publish; no database row exists before that point except for any `media_assets` rows created during upload.

## Components and Interfaces

The system is organized into the following components, mirroring the architecture diagram above:

- **Creator** (client components under `app/(creator)/`): content entry (Req 1), clip selection (Req 2), text styling/placement (Req 3), Preview (Req 4).
- **Player** (`components/player/`): the single shared component implementing the state machine below, used by Preview, Recipient_View, and Judge_Demo (Req 4.2, 5, 9, 18.2).
- **Recipient_View** (`app/c/[token]/`): Sealed_Letter, Open Letter gate, playback, Final_Card (Req 8, 10).
- **Judge_Demo** (`app/demo/`): bundled-asset-only Player session (Req 18).
- **Upload pipeline** (`app/api/uploads/*`, `lib/storage/`): `StorageAdapter` interface with a Supabase Storage implementation and a local filesystem implementation for dev (Req 11, A2).
- **Media_Pipeline** (`lib/media/*`, `app/api/media/process/`, `scripts/process-media.ts`): probe, decode-check, loudness measurement/attenuation, atomic persistence (Req 12, 13, 14).
- **Publishing/Card service** (`app/api/cards/*`, `lib/cards/`): server-side duration computation, Safe_Media verification, token generation (Req 6, 7, 15).
- **Email service** (`lib/email/*`, `app/api/cards/[token]/email/`): `EmailAdapter` interface with mock and Brevo implementations, idempotency and rate-limit checks (Req 19, 20, 21).
- **Cleanup service** (`app/api/cron/cleanup/`, `lib/cleanup/`): secret-gated expiry and abandonment sweep (Req 16, 17).
- **Clock abstraction** (`lib/clock.ts`): single time source with test/dev override (Req 16.4, A17).

Interfaces are defined as TypeScript interfaces so each implementation (Supabase Storage vs. local filesystem; Brevo vs. mock) is swappable without touching callers:

```typescript
// lib/storage/adapter.ts
export interface StorageAdapter {
  createUploadTarget(input: { maxBytes: number; contentType: string }):
    Promise<{ uploadToken: string; pathname: string }>;
  confirmUpload(pathname: string): Promise<{ sizeBytes: number }>;
  readSignedUrl(pathname: string, ttlSeconds: number): Promise<string>;
  delete(pathname: string): Promise<void>;
}

// lib/storage/supabase-adapter.ts (shape)
// Uses a server-only Supabase client created with the service role key
// (never exposed to the client bundle), never the anon/publishable key,
// so signed-upload/signed-read issuance does not depend on Row Level
// Security policies on the storage.objects table.
export class SupabaseStorageAdapter implements StorageAdapter {
  // createUploadTarget -> supabase.storage.from(bucket).createSignedUploadUrl(pathname)
  // confirmUpload      -> supabase.storage.from(bucket).list(...) / head request for size
  // readSignedUrl      -> supabase.storage.from(bucket).createSignedUrl(pathname, ttlSeconds)
  // delete             -> supabase.storage.from(bucket).remove([pathname])
}
```

See the Email Adapter section below for the equivalent `EmailAdapter` interface.

## Data Models

Drizzle schema, Supabase Postgres. All primary identifiers are opaque UUIDs or random tokens; no PII in any indexed or loggable column (15.2, 15.5).

```typescript
// db/schema.ts
import { pgTable, uuid, varchar, text, integer, real, boolean,
         timestamp, jsonb, index } from "drizzle-orm/pg-core";

export const cards = pgTable("cards", {
  id: uuid("id").primaryKey().defaultRandom(),
  token: varchar("token", { length: 43 }).notNull().unique(), // 128-bit, base64url (Req 15.1)
  // Content fields (never placed in any URL or log line — Req 15.2, 15.5)
  recipientName: text("recipient_name"),
  occasion: varchar("occasion", { length: 32 }),
  customOccasion: text("custom_occasion"),
  openingText: text("opening_text"),
  finalMessage: text("final_message"),
  senderDisplayName: text("sender_display_name"),
  isAnonymous: boolean("is_anonymous").notNull().default(false),

  greetingSlot: jsonb("greeting_slot").notNull(), // { kind: "template"|"upload", mediaAssetId?, templateClipId? }
  scareSlot: jsonb("scare_slot").notNull(),
  overlayTextStyle: jsonb("overlay_text_style").notNull(), // font, size, color, x/y fractions (Req 3.5)
  finalMessageStyle: jsonb("final_message_style").notNull(),

  timedDurationMs: integer("timed_duration_ms"), // server-computed only (Req 6.1, 6.3)
  status: varchar("status", { length: 16 }).notNull().default("draft"), // draft|published|expired|purged
  publishedAt: timestamp("published_at", { withTimezone: true }),
  expiryAt: timestamp("expiry_at", { withTimezone: true }), // publishedAt + 7 days exactly (Req 16.1)
  expired: boolean("expired").notNull().default(false),

  recipientEmailHash: varchar("recipient_email_hash", { length: 64 }), // hashed, not logged in plaintext
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  tokenIdx: index("cards_token_idx").on(t.token),
  expiryIdx: index("cards_expiry_idx").on(t.expiryAt),
}));

export const mediaAssets = pgTable("media_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  cardId: uuid("card_id"), // nullable until attached to a published Card
  slot: varchar("slot", { length: 8 }).notNull(), // "greeting" | "scare"
  storagePathname: text("storage_pathname").notNull(), // private Supabase Storage object key, never a public URL (Req 15.3)
  status: varchar("status", { length: 16 }).notNull().default("uploading"), // uploading|processing|safe|rejected
  containerFormat: varchar("container_format", { length: 16 }),
  videoCodec: varchar("video_codec", { length: 16 }),
  audioCodec: varchar("audio_codec", { length: 16 }),
  durationMs: integer("duration_ms"),
  sizeBytes: integer("size_bytes"),
  integratedLufs: real("integrated_lufs"),
  truePeakDbtp: real("true_peak_dbtp"),
  shortTermMaxLufs: real("short_term_max_lufs"),
  audioSilent: boolean("audio_silent").notNull().default(false), // fallback applied (Req 13.5)
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  abandonedCutoffAt: timestamp("abandoned_cutoff_at", { withTimezone: true }), // createdAt + 24h (A13)
});

export const emailSends = pgTable("email_sends", {
  id: uuid("id").primaryKey().defaultRandom(),
  cardId: uuid("card_id").notNull(),
  idempotencyKey: varchar("idempotency_key", { length: 64 }).notNull(),
  recipientEmailHash: varchar("recipient_email_hash", { length: 64 }).notNull(),
  status: varchar("status", { length: 16 }).notNull(), // accepted|failed
  providerMessageId: text("provider_message_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  idemIdx: index("email_sends_idem_idx").on(t.cardId, t.idempotencyKey),
}));

export const rateLimitCounters = pgTable("rate_limit_counters", {
  id: uuid("id").primaryKey().defaultRandom(),
  bucketKey: varchar("bucket_key", { length: 128 }).notNull(), // e.g. "signurl:<clientHash>:<windowStart>"
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer("count").notNull().default(0),
}, (t) => ({
  bucketIdx: index("rate_limit_bucket_idx").on(t.bucketKey, t.windowStart),
}));

export const demoSessions = pgTable("demo_sessions", {
  // Judge_Demo creates no persistent Card_Link (Req 18.3); this table only
  // logs anonymous counters for capacity awareness, no tokens or content.
  id: uuid("id").primaryKey().defaultRandom(),
  viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
});
```

Migrations are plain Drizzle-generated SQL under `drizzle/`, generated and applied against `DIRECT_URL` (Supabase direct connection, not the pooler) via `drizzle-kit`/`npm run migrate`, applying cleanly from an empty database (23.4). The app's runtime queries use `DATABASE_URL` (Supavisor transaction pooler, port 6543) with `prepare: false` on the Postgres.js client, since the shared pooler does not support prepared statements in transaction mode.

## API Routes

| Route | Method | Purpose | Requirements |
|---|---|---|---|
| `/api/uploads/sign` | POST | Issue a client-upload token bounded to `Max_Upload_Bytes` and `Allowed_Formats`; creates a `media_assets` row in `uploading` status | 11.3, 11.4, 21.1 |
| `/api/uploads/complete` | POST | Client notifies upload finished; enqueues/invokes Media_Pipeline | 11.6, 14 |
| `/api/media/process` | POST (internal, invoked by `/uploads/complete`) | Runs ffprobe/ffmpeg validation, measurement, normalization; atomic DB update on success | 12, 13, 14.6, 14.7 |
| `/api/cards` | POST | Publish: server recomputes `Timed_Duration`, verifies `Safe_Media` on both Slots, persists Card, returns token | 6, 7.1, 21.2 |
| `/api/cards/[token]` | GET | Fetch Sealed_Letter metadata; checks existence + expiry; indistinguishable response for unknown/malformed tokens | 8.1, 15.6, 16.2 |
| `/api/cards/[token]/media/[slot]` | GET | Stream/sign Safe_Media for Preview/Recipient_View/Judge_Demo | 12.6, 15.4 |
| `/api/cards/[token]/email` | POST | Send invite via `EmailAdapter`, idempotent, rate-limited | 19, 20, 21.2, 21.3 |
| `/api/cron/cleanup` | GET | Secret-gated (`Authorization: Bearer $CRON_SECRET`, as Vercel Cron sends); deletes expired Card media and abandoned uploads | 17 |
| `/demo` (page) + `/api/demo/media/[slot]` | GET | Judge_Demo, bundled Template only, no persistence | 18 |
| `/dev/mailbox` (dev-only page) | GET | Renders `Mock_Mailbox` contents | 20.3 |

All routes read `Max_Upload_Bytes`, rate-limit windows, and thresholds from one configuration module (`lib/config.ts`), sourced from environment variables documented in `.env.example` (23.1).

## Player State Machine (shared by Preview, Recipient_View, Judge_Demo)

```mermaid
stateDiagram-v2
    [*] --> sealed: mount (Recipient_View/Judge_Demo) or preview-ready (Preview)
    sealed --> greeting: Open Letter activated (click/tap) (Req 8.3, 8.4)
    greeting --> transition: Greeting_Clip ends (Req 5.1)
    transition --> jumpscare: transition/cut completes (Req 5.2)
    jumpscare --> final: Scare_Clip ends (Req 5.4)
    greeting --> final: Skip to Message (Req 9.5)
    jumpscare --> final: Skip to Message (Req 9.5)
    greeting --> error: load fails / autoplay blocked (Req 9.6)
    jumpscare --> error: load fails / autoplay blocked (Req 9.6)
    error --> final: "read the message" control (Req 9.7)
    error --> greeting: "continue" control (resume current clip)
    final --> [*]: Recipient leaves page

    note right of sealed
        No media playback starts
        before Open Letter (Req 8.3)
    end note
    note right of greeting
        Sound starts off; mute/unmute
        affects greeting+following (Req 9.1, 9.3, 9.4)
    end note
```

This single `usePlayerMachine` hook (implemented with a small reducer, no external state library needed) drives the `<Player>` component, used identically by Preview (Requirement 4.2), Recipient_View, and Judge_Demo (18.2). `Reduced_Motion` swaps the `transition` state's blood-drip/animated visuals for static or opacity-only equivalents (8.6) without changing the state graph.

Requirement 41 adds a `ritual` scene between the greeting and the ending. The diagram above is the original graph; the current transitions are in "Rituals (Requirements 41 to 44)" at the end of this document.

## Wish and Dread Moods (Requirements 30 to 34)

This section replaces the Cinematic Backdrop below (Requirement 29, retired). It also replaces the recipient-side Wish/Dread picker that the `thai` branch added in commit `c8e6542` (`MoodPicker`, the `choose` scene): the Sender picks the Mood, the Recipient never does (32.2). The pure `mood-machine.ts` reducer from that commit is kept and reused for the Unmasking.

### Flow

```mermaid
flowchart LR
    L["/ (Wish_Look)"] -->|Create a card| CW["/create (wish)"]
    L -->|pull spider past threshold, or click / Enter| U[Unmasking + Unmask_Sound] --> LD["/ (Dread_Look)"] -->|Plan the scare| CD["/create?mood=dread"]
    CW -->|publish| W["Card mood=wish"]
    CD -->|publish| D["Card mood=dread"]
    W --> E1[Envelope] --> G1[Greeting, Wish_Look] --> F1["Final_Card, Wish_Look<br/>Make your own card → /"]
    D --> E2[Same Envelope] --> G2[Greeting, Wish_Look] --> UM[Unmasking in transition] --> S[Scare_Clip] --> F2["Final_Card, Dread_Look<br/>Prank someone else → /create?mood=dread"]
```

### Components

| Component | Role | Requirements |
|---|---|---|
| `components/mood/MoodProvider.tsx` | Sets `data-mood` on `<html>`; CSS variables for colors and fonts switch on it | 31.2, 31.4 |
| `components/landing/SpiderLure.tsx` | SVG spider on an SVG `<path>` thread. Pointer events with `setPointerCapture` and `touch-action: none`. Pull distance maps to a 0–1 `--pull` variable that darkens the page. Past `SPIDER.pullThresholdPx` on release, dispatches `UNMASK`; below it, springs back. It is a `<button>` named "Pull the spider", so click, Enter and Space also dispatch `UNMASK` | 30.2 to 30.6 |
| `components/mood/Unmasking.tsx` | Runs the change: background wash, logo "& Dread" drips in, cobwebs scale in from the corner, each Icon_Pair crossfades with a slight scale so the shared silhouette appears to morph. Calls `onDone` after at most 3 s. Reduced motion: one opacity crossfade | 30.5, 30.9, 30.10, 32.4 |
| `components/mood/MoodIcon.tsx` | Renders one Icon_Pair; shows the Wish or Dread SVG by mood | 30.5 |
| `Player` | Takes `card.mood`. Wish: `greeting → final`. Dread: the existing `greeting → transition → jumpscare → final`, with `<Unmasking>` as the transition overlay | 32.3 to 32.5, 32.8 |
| `app/c/[token]/opengraph-image.tsx` | `next/og` `ImageResponse` 1200 × 630 Envelope with recipient name and stamp; generic Envelope for unknown, malformed or expired tokens | 33 |

### State

`components/landing/Landing.tsx` keeps its own phase: `idle` (Wish_Look) `-> pull -> unmask` (`fade` under reduced motion) `-> dread`. In `dread` the Dread scene loses `inert`, its "Plan the scare" button (the same box as "Create a card", now dripping red) takes focus, and the visitor stays on `/` until they activate it. A partial pull lives only in refs and DOM transforms, so springing back never re-renders React. The Player state graph gains one rule: when a card has no jumpscare, `GREETING_ENDED` goes to `final`.

The Unmask_Sound plays from the same user gesture that ends the pull (release, click or key), so browsers allow it. A small script measures it with `lib/media/measure.ts`, attenuates it to the Peak_Cap and Short_Term_Limit (30.12), and writes it under `public/sfx/`.

### Data model and API

- `cards.mood varchar(8) not null default 'dread'`. The default keeps existing rows valid. New migration under `drizzle/`.
- `POST /api/cards` accepts `mood`. For `wish`, `scareSlot` must be absent and Timed_Duration is the greeting duration. For `dread`, both Slots are required and the Unmasking time (`MOOD.unmaskMs` in `lib/config.ts`) is added. Template IDs must match the Mood (31.6).
- `GET /api/cards/[token]` returns `mood` with the rest of the playable card. The Envelope component does not receive it, so the sealed screen, title and metadata are identical for both Moods (32.1).

### Manifest

```json
{
  "version": 2,
  "templates": [
    {
      "id": "wish-confetti",
      "mood": "wish",
      "label": "Confetti",
      "license": "Pexels License",
      "sourceUrl": "https://www.pexels.com/video/…",
      "greeting": { "file": "public/templates/wish-confetti.mp4", "src": "/templates/wish-confetti.mp4", "durationMs": 9000 }
    },
    {
      "id": "dread-candles",
      "mood": "dread",
      "label": "Candles go out",
      "license": "Pixabay Content License",
      "sourceUrl": "https://pixabay.com/videos/…",
      "greeting": { "file": "…", "src": "…", "durationMs": 8000 },
      "scare": { "file": "…", "src": "…", "durationMs": 4000 }
    }
  ]
}
```

`lib/templates.ts` stays the only reader and gains `templatesFor(mood)`. `scripts/check-templates.ts` adds the mood rules in 34.3.

### Assets

| Asset | Source | Format |
|---|---|---|
| Spider body (legs as separate groups) | Team | SVG |
| Hero scene pair: `scene/garden-wish.webp` (garden by day) and `scene/garden-dread.webp` (the same place as a graveyard by night), same composition, behind a half-words, half-card hero. Dread letter: `dread/letter.webp`. All Canva AI | Team | WebP |
| Cobwebs: two top corners and a torn bottom-left web with hanging threads and dew, all drawn in code (`components/landing/cobweb.ts`) | Code | SVG |
| Stamp | Team | SVG |
| 4 Wish greeting clips, 4 Dread greeting + scare pairs | Pexels, Pixabay, Mixkit, or FFmpeg | MP4 after re-encode |
| Unmask_Sound | Pixabay or Mixkit sound effects | MP3/M4A after measurement |
| Wish fonts: Playfair Display, Dancing Script. Dread fonts: Nosifer, Creepster | Google Fonts (OFL-1.1), self-hosted | WOFF2 |

### Tradeoffs

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Icon morph | Crossfade plus scale between paired SVGs | True path morphing (Flubber, GSAP MorphSVG) | Works with any team-drawn SVG and with PNGs; no new dependency. Matching silhouettes make the crossfade read as a morph |
| Mood in URL | Query string | Cookie or sessionStorage | Visible, shareable, survives reload, no consent banner |
| Same Envelope for both moods | Yes | Mood-tinted envelope | Any visible difference would let a Recipient guess the twist (8.2, 32.1) |

## Cinematic Backdrop (Requirement 29, retired)

Retired on 2026-12-01 and replaced by the section above. Kept as a record of task 14.

One persistent decorative `<video>` lives in a client `BackdropProvider` mounted in `app/layout.tsx`, so it survives client-side navigation between `/`, `/create` and `/demo`. It is not rendered on `/c/[token]` (29.4). A pure reducer (`components/backdrop/backdrop-machine.ts`, no DOM) drives it, mirroring `player-machine.ts`.

```mermaid
stateDiagram-v2
    [*] --> intro: load "/" (also on reload)
    [*] --> held: land on /create or /demo
    intro --> introPlaying: Explore (user gesture, sound on)
    introPlaying --> held: currentTime >= 2.15 s, pause and seek to 2.15 s
    held --> outroPlaying: publish succeeded (user gesture)
    outroPlaying --> ended: video ended, Skip, error, or timeout
    ended --> held: Create another card / Prank someone else
    held --> intro: reload "/"
```

- **Precise stop.** The pause at 2.15 s uses `requestVideoFrameCallback` (fallback `requestAnimationFrame`), never `timeupdate`, which fires only a few times per second.
- **Asset.** `scripts/process-backdrop.ts` re-encodes the team's footage to H.264 + AAC with `+faststart`, writes `public/backdrop/intro.mp4`, and extracts three still frames (0 s, 2.15 s, last frame) as WebP. Stills cover the loading and error cases so the page never flashes black. The script measures loudness with `lib/media/measure.ts` and luminance changes per second, and attenuates audio to the same caps as other clips (13.2, 13.4, 29.12). Only the `BACKDROP` constants in `lib/config.ts` hold the paths and `introEndSeconds`.
- **Publish.** `Creator.publish()` still creates the Card first and stores `published`. `SharePanel` renders only when the backdrop phase is `held` with no outro pending, `ended`, or when the outro failed or timed out (29.5, 29.7, 29.8). Validation or API errors never start the outro (29.6).
- **Reduced motion.** The provider starts in `held`, there is no Explore gate, and the share section shows at once (29.11).
- **Tests.** No test-only flag. The shared `publish()` e2e helper clicks the real Skip control when the outro appears, so existing specs stay fast and the production path is what runs. `e2e/backdrop.spec.ts` covers the intro, the outro, Skip, failure and reduced motion.
- **Decorative.** The element is `aria-hidden`, fixed behind content, with a dark scrim so text keeps a 4.5:1 contrast ratio (29.13).

## Text Layout Model (Overlay_Text and Final_Card text)

- Position is stored as `{ xFraction: number, yFraction: number }` in `[0, 1]`, relative to the top-left of the `Video_Frame` — the visible rendered rectangle of the video **excluding letterbox bars** (3.5).
- On render, the client measures the actual `Video_Frame` rectangle (accounting for `object-fit: contain` letterboxing against the container), then computes pixel position as `frame.x + xFraction * frame.width`, `frame.y + yFraction * frame.height`. This recomputation re-runs on resize and on aspect-ratio change (3.6, via a `ResizeObserver` + `loadedmetadata` listener).
- **Safe bounds clamp**: before persisting a drag/keyboard move, the text box's rendered bounding rectangle is clamped so all four edges stay within a configurable inset (default 4% of frame width/height) from the Video_Frame edges (3.7). Clamping operates in pixel space, then the clamped pixel position is converted back to fractions for storage.
- Arrow-key nudges move by a fixed step (default 1% of frame width/height) while Overlay_Text has focus (3.4). Mouse/touch drag and the non-drag keyboard alternative call the same `clampAndCommit(xFraction, yFraction)` function, satisfying the non-drag alternative requirement (22.3).
- The Final_Card message uses the identical component with its own independent style/position record (3.8), rendered over a static background rather than a video frame (so `Video_Frame` there is the image/background rectangle).

## Audio Processing Pipeline (Media_Pipeline)

Pipeline stages, run inside `/api/media/process` (server) and `scripts/process-media.ts` (local/CI, same core module):

1. **Probe** (`ffprobe-static`): extract actual container, codec, duration, and size by reading file bytes, ignoring extension/MIME (12.1).
2. **Decode check**: attempt a full decode pass (`ffmpeg -v error -i input -f null -`); any decode error fails the Upload (12.2, 12.3).
3. **Format/size/duration gate**: reject if container+codec pair is not in `Allowed_Formats`, or size > `Max_Upload_Bytes`, or duration > `Max_Timed_Duration` (12.3).
4. **Loudness measurement** (`ffmpeg -af ebur128=peak=true`): capture integrated LUFS, true peak (dBTP), and short-term max LUFS for each clip with an audio track (13.1).
5. **Attenuation rules** (13.2–13.4), applied via a second `ffmpeg -af loudnorm=...,alimiter=...` pass:
   - If measured true peak > Peak_Cap (-1.5 dBTP), apply gain reduction/limiting until true peak ≤ Peak_Cap, even if the Greeting_Clip has no audio (13.2).
   - If both clips have audio, attenuate the Scare_Clip so integrated loudness ≤ Greeting_Clip integrated loudness + 0 LU offset (13.3, A8).
   - If Scare_Clip short-term loudness > Short_Term_Limit (-14 LUFS short-term), attenuate/limit further until it is at or below the limit (13.4).
6. **Re-measure** post-processing to confirm compliance; if measurement or enforcement cannot be completed (e.g., corrupt stream metrics), strip audio and set `audioSilent = true` rather than serving an unverified track (13.5, A9).
7. **Atomic persistence**: one `UPDATE media_assets SET status='safe', durationMs=..., integratedLufs=..., truePeakDbtp=..., shortTermMaxLufs=..., audioSilent=... WHERE id=...` — success and all measurements land together, or the row stays `processing`/`rejected` (14.6, 14.7).

```typescript
// lib/media/measure.ts (shape, not full implementation)
export interface LoudnessMeasurement {
  integratedLufs: number;
  truePeakDbtp: number;
  shortTermMaxLufs: number;
}

export async function measureLoudness(filePath: string): Promise<LoudnessMeasurement | null> {
  // runs ffmpeg -i filePath -af ebur128=peak=true -f null -, parses stderr
}

export async function attenuateToTargets(
  filePath: string,
  outPath: string,
  targets: { peakCapDbtp: number; integratedCeilingLufs: number; shortTermLimitLufs: number },
): Promise<LoudnessMeasurement> {
  // iterative ffmpeg loudnorm + alimiter pass, re-measures after
}
```

The repository contains a `Loud_Fixture` (`fixtures/loud-scare.mp4`, deliberately mastered above all three thresholds) and an automated check (`scripts/check-loud-fixture.ts`, run in CI and documented in `docs/TEMPLATES.md`) that records before/after integrated LUFS, true peak, and short-term max for this fixture (13.8). `docs/DEPLOYMENT.md` states each threshold, the enforcement mechanism, the fixture's measured before/after values, and that these are digital signal limits, not guaranteed ear-level loudness (13.9).

## 30-Second Budget Enforcement

- `Timed_Duration = greetingDurationMs + scareDurationMs + transitionAddedMs`, where `transitionAddedMs` is 0 if the transition is an overlay on the Greeting_Clip's tail (5.2) or a small fixed constant if it is an added cut (configurable, default 0).
- Durations used in this computation always come from `media_assets.durationMs` (server-verified by ffprobe) or `Template_Manifest` entries — never from any client-supplied value (6.1, 6.3).
- The Creator shows this sum reactively whenever either Slot changes, alongside `Max_Timed_Duration` (6.4, 4.6).
- On publish, `/api/cards` recomputes `Timed_Duration` server-side from the database rows; if it exceeds 30000 ms, the request is rejected with an English error naming the excess in seconds and **no Card row is created** (4.7, 6.2).

## Expiration Enforcement and Cleanup

- `expiryAt = publishedAt + 7 days` exactly, set once at publish time (16.1).
- Every read path (`GET /api/cards/[token]`, media routes) calls `clock.now() >= card.expiryAt` before returning content, independent of whether `Cleanup_Job` has run yet (16.2). On expiry, the Recipient_View shows "This surprise has expired" with no call to action (16.3).
- `Clock` is a single abstraction (`lib/clock.ts`) reading `CLOCK_OVERRIDE_ISO` only when `NODE_ENV !== "production"`, enabling deterministic 7-day-advance tests (16.4, A17, 27.9).
- **Cleanup_Job** (`/api/cron/cleanup`, invoked by a Vercel Cron configured for once-daily per the Hobby limit verified above) requires an `Authorization: Bearer <CRON_SECRET>` header match (Vercel Cron issues GET requests and adds this header when `CRON_SECRET` is set) or it refuses (17.7, 17.5). Each run:
  1. Finds Cards where `expiryAt <= now()` and `status != 'purged'`; deletes each Card's media objects from Supabase Storage **before** clearing the `media_assets` row references (17.6), then marks the Card `purged` keeping only token/publishedAt/expiryAt/expired-flag (16.5).
  2. Finds `media_assets` rows with `status IN ('uploading','processing')` and `abandonedCutoffAt <= now()` with no attached `cardId`; deletes their Supabase Storage objects and the rows (17.2, A13).
  3. Leaves Template and Judge_Demo bundled assets untouched — they are never represented as `media_assets` rows, only as `Template_Manifest` file paths (17.3).
  4. On a per-object deletion failure, logs the failure and leaves that Card/asset for retry on the next run without aborting the rest of the batch (17.4).

## Judge Demo Switch

`DEMO_ENABLED` (env var, default `"true"`, A16) is read once per request by `/demo` and `/api/demo/media/[slot]`. When `false`, both respond with an English "unavailable" page/response (18.6). The switch is documented in `docs/DEPLOYMENT.md` with the statement that it stays on throughout judging (18.7). Judge_Demo never checks `expiryAt` and never writes a `cards` row (18.3, 18.4).

## Email Adapter (Mock + Brevo) with Idempotency

```typescript
// lib/email/adapter.ts
export interface EmailSendResult {
  status: "accepted" | "failed";
  providerMessageId?: string;
}

export interface EmailAdapter {
  send(input: {
    toEmail: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<EmailSendResult>;
}

// lib/email/mock-adapter.ts — writes to Mock_Mailbox table/file, labeled
// "Local mock, not real email" (Req 20.3), used whenever BREVO_API_KEY is unset
export class MockEmailAdapter implements EmailAdapter { /* ... */ }

// lib/email/brevo-adapter.ts — calls Brevo transactional API with a
// server-only API key (Req 20.2, 20.9)
export class BrevoEmailAdapter implements EmailAdapter { /* ... */ }
```

Send flow (`/api/cards/[token]/email`):
1. Validate the Card is not an Anonymous_Card mismatch; build subject per 19.2/19.3 and escape every Sender-supplied value inserted into the fixed English template (19.1, 19.6, 19.8).
2. Compute `idempotencyKey = sha256(cardId + recipientEmailHash)`; if an `email_sends` row with the same `(cardId, idempotencyKey)` exists within the 10-minute window (A14), return that row's stored status without sending again (20.6).
3. Check `rate_limit_counters` for per-Card, per-client-address, and per-day buckets (20.7, 21.2); if exceeded, respond `429` with an English retry-after message (20.8, 21.3).
4. Call the configured `EmailAdapter`; on provider acceptance record `accepted` and return it to the Sender; on rejection/no-response record `failed` and do not show accepted (20.4, 20.5). A failed attempt never removes the Card or disables Copy Link (7.6).
5. The From address and all headers come from server configuration; no Sender-supplied header or markup is honored (19.7). Each send targets exactly one recipient (19.9).

`docs/DEPLOYMENT.md` records: Brevo's verified sender/domain authentication requirement (a free @gmail-type address cannot be used as sender; a verified domain with SPF+DKIM is required for Gmail/Yahoo/Microsoft inboxes), the 300/day free limit, and the exact inbox used for real-send verification (20.11, 20.12).

## Security and Privacy

- **Opaque IDs**: Card_Link token is ≥128 bits from a CSPRNG (`crypto.randomBytes(16)`, base64url-encoded), stored and indexed as `cards.token` (15.1).
- **No PII in URLs**: the token is the only path segment; names, emails, and message text never appear in any URL, query string, or log line (15.2). Logs use `recipientEmailHash` (salted SHA-256) rather than raw addresses (15.5).
- **Private media**: all Uploads live in a private Supabase Storage bucket (not public); objects have no public URL, and reads go through an authenticated server route that checks Card existence/expiry before streaming or generating a short-lived `createSignedUrl` read (15.3, 15.4).
- **Indistinguishable failure responses**: `GET /api/cards/[token]` returns the same HTTP status and body shape (a generic 404 JSON payload) whether the token is syntactically malformed or well-formed but unknown (15.6).
- **No tracking side effects on read**: any GET of a Card_Link — including an email client's link-scanning prefetch — performs read-only queries and never mutates `cards` (8.9).
- **Secrets**: `BREVO_API_KEY`, `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` are server-only env vars, never sent to the client bundle or echoed in responses/logs (20.9). The Supabase **service role key** in particular bypasses Row Level Security and is the only key the server uses for storage signing and privileged queries — it is never prefixed `NEXT_PUBLIC_`, never imported by a client component, and no anon/publishable key is required since the App has no end-user Supabase Auth session. `.env.example` lists every variable with no values (23.1), and `.gitignore` excludes `.env`/`.env.local` (23.2).

## Environment Variables

All variables are server-only unless noted; none are prefixed `NEXT_PUBLIC_`, and `.env.example` lists each with no value (23.1).

| Variable | Purpose | Required in production? |
|---|---|---|
| `DATABASE_URL` | Supabase Postgres via the Supavisor **transaction pooler** (port 6543); runtime queries, `prepare: false` | Yes |
| `DIRECT_URL` | Supabase Postgres **direct connection** (port 5432); used only by `drizzle-kit` for generating/applying migrations | Yes (migration time) |
| `SUPABASE_URL` | Project URL (e.g. `https://<project-ref>.supabase.co`), used to construct the Supabase client for Storage | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key for the server-only Supabase client; issues signed upload/read URLs and bypasses Storage RLS; never shipped to the client bundle | Yes |
| `BREVO_API_KEY` | Brevo transactional email API key; absence selects the mock adapter automatically | No (mock fallback) |
| `EMAIL_FROM` | From address for outgoing mail | No (mock fallback) |
| `CRON_SECRET` | Shared secret the daily Cleanup_Job cron must present | Yes |
| `DEMO_ENABLED` | Judge_Demo switch, default `"true"` | No |
| `CLOCK_OVERRIDE_ISO` | Clock override, read only outside `NODE_ENV=production` | No (dev/test only) |

The remaining variables (`BREVO_API_KEY`, `EMAIL_FROM`, `CRON_SECRET`, `DEMO_ENABLED`, `CLOCK_OVERRIDE_ISO`, config limits) are unchanged.

## Bundled Template Manifest and Clip Generation

`Template_Manifest` (`templates/manifest.json`) lists the one built-in Greeting_Clip/Scare_Clip pair with their file paths, durations, and metadata — the only source the app reads for Template playback (24.1):

```json
{
  "templates": [
    {
      "id": "default",
      "label": "Classic Wish & Dread",
      "greeting": { "path": "templates/clips/greeting-default.mp4", "durationMs": 9000 },
      "scare": { "path": "templates/clips/scare-default.mp4", "durationMs": 4000 }
    }
  ]
}
```

Clips are generated, not licensed stock footage, with FFmpeg `lavfi` virtual sources so there is no third-party footage licensing risk (A12):

```bash
# Greeting clip: warm gradient + soft vignette + ambient tone (scripts/generate-template-clips.sh)
ffmpeg -f lavfi -i "gradients=s=1080x1920:d=9:c0=0xFFE9C4:c1=0xFFB65C,vignette=PI/5" \
       -f lavfi -i "sine=frequency=220:duration=9,volume=0.05" \
       -c:v libx264 -c:a aac templates/clips/greeting-default.mp4

# Scare clip: desaturated flash-cut + noise burst + sub-bass sting
ffmpeg -f lavfi -i "color=c=black:s=1080x1920:d=4,noise=alls=12:allf=t,eq=brightness=-0.1" \
       -f lavfi -i "sine=frequency=55:duration=0.4,volume=0.3" \
       -c:v libx264 -c:a aac templates/clips/scare-default.mp4
```

A manifest-check script (`scripts/check-templates.ts`) validates every entry against the actual file for existence, decodability, duration, and audio-limit compliance, and against `Max_Timed_Duration`; it exits nonzero with an English message naming the failed entry on any mismatch (24.3, 24.4). `docs/TEMPLATES.md` documents replacement steps and metadata updates (24.5); `docs/ATTRIBUTIONS.md` records the license for every bundled clip, font, and sound (24.6, 3.10).

## Kiro Workspace Artifacts

- **Steering** (`.kiro/steering/product.md`, `tech.md`, `structure.md`, plus file-scoped `media-pipeline.md` and `player.md` using `inclusion: fileMatch`): the first three are always-included context describing the product's purpose, the verified stack above, and the repository layout (25.4).
- **Skills** (`.kiro/skills/wish-dread-media-qa/SKILL.md`, `.kiro/skills/wish-dread-release-check/SKILL.md`): each with YAML frontmatter following the open Agent Skills standard that Kiro uses (`name` and `description` required; `name` lowercase letters, digits, and hyphens, matching the folder name; `description` one sentence naming what the skill covers and when to use it, since Kiro loads only these two fields at startup). Verify the format against https://kiro.dev/docs/skills/ when writing the files, bodies naming real scripts (`npm run check:loud`, `npm run check:templates`, `npm run verify`, `npx playwright test`) and how to invoke them (25.5).
- **Agent** (`.kiro/agents/qa-release-agent.md`): a project custom agent for QA and release review. Kiro accepts a Markdown file with YAML frontmatter (config fields) and a body (system prompt), or an equivalent JSON file. Frontmatter: `name`, `description`, `tools: ["read", "shell"]` (no `write`), `resources: ["file://docs/TEST_REPORT.md", "skill://.kiro/skills/**/SKILL.md"]`, and `permissions.rules` allowing the `shell` capability only for `npm run test*`, `npm run verify`, `npm run check:*`. Field names for tools and permissions changed in IDE 1.0 / CLI V3, so verify against https://kiro.dev/docs/custom-agents/configuration-reference/ when writing the file (25.6).
- **Hook** (`.kiro/hooks/template-manifest-check.json`): a `PostFileSave` hook with matcher `templates/manifest\.json$` that runs `npm run check:templates`. It is scoped to one file, so it is fast and local. `docs/KIRO_USAGE.md` documents the same command for running it directly without Kiro. A second hook (`PostTaskExec` running `npm run verify`) is optional and not part of the required plan; if added, it must be documented and exercised the same way (25.7).
- `docs/KIRO_USAGE.md` states what each artifact did, which files demonstrate the work, reproduction steps, and whether each feature was configured only or actually exercised during development (25.8). `docs/DEVPOST.md` draws its Kiro claims only from that file (25.9).

## Error Handling

All error states surface in English with a cause and a next step (22.5), via a shared `AppError` shape returned by API routes and rendered by a shared `<ErrorNotice>` component.

| Failure | Handling | Requirements |
|---|---|---|
| Empty required text field (recipient name, opening text, final message) | Inline English error beside the field; publish blocked client- and server-side | 1.5 |
| Timed_Duration exceeds Max_Timed_Duration (Preview or publish) | English error stating the excess in seconds; Preview still renders, publish blocked, no Card created | 4.7, 6.2 |
| Upload rejected by Media_Pipeline (format, decode, size, duration) | English message naming the failed check and the corrective action; retry re-uses the existing Slot with no duplicate media record | 11.7, 11.8, 12.3 |
| Media_Pipeline fails partway (process crash, timeout) | Slot left in a retryable state; no partially processed file is ever marked `safe` or served | 14.7 |
| Loudness cannot be measured/enforced | Clip audio stripped and marked silent, or Upload rejected with a corrective message | 13.5 |
| Clip fails to load, or browser blocks autoplay | Player shows an English message with "continue" and "read the message" controls | 9.6, 9.7 |
| Email send fails or provider does not respond | Card and Copy Link remain usable; English error shown; send recorded as `failed`, never `accepted` | 7.6, 20.5 |
| Send/signed-URL/publish rate limit exceeded | HTTP 429 with an English message stating when the Sender can retry | 20.8, 21.3 |
| Request for expired Card or its media | "This surprise has expired" page with no call to action | 16.3 |
| Request for unknown or malformed Card token | Identical generic 404 response for both cases | 15.6 |
| Cleanup_Job deletion failure for one object | Failure recorded; retried on next run; other deletions in the same run proceed unaffected | 17.4 |
| Cleanup_Job or Judge_Demo invoked without required secret/switch | Cleanup refuses without `CRON_SECRET`; Judge_Demo serves an English unavailable page when `DEMO_ENABLED=false` | 17.7, 18.6 |
| Email credentials absent | Mock_Mailbox adapter used automatically; Copy Link and Judge_Demo remain fully functional | 20.10 |

## Testing Strategy

- **Unit tests (Vitest)**: pure-logic coverage for duration computation (6.1–6.3), text-layout clamping (3.5–3.7), loudness attenuation math (13.2–13.4), idempotency-key derivation (20.6), rate-limit bucket logic (20.7, 21.2–21.4), and the `Clock` abstraction (16.4). Media-pipeline unit tests run `ffprobe`/`ffmpeg` against small fixture files, including the `Loud_Fixture`.
- **Integration tests**: `/api/cards` publish flow against the four Template/Upload Slot combinations (27.4); expiry enforcement with an overridden clock advanced past 7 days (27.9); `Cleanup_Job` deletion correctness; Brevo adapter against a sandboxed send (documented, not assumed) and the mock adapter path (27.8).
- **End-to-end (Playwright)**: full story scenario in `e2e/story.spec.ts` with the Congrats Dread video Template (was the anniversary scenario until 2026-12-01) — bundled clips, personal text, dragged Overlay_Text, Jumpscare preview, publish, opening in a separate browser context, mobile viewport (375×812-class) typography/placement, scene order including the Ritual, untimed Final_Card, "Prank someone else", fresh playback on reopen (27.3). Runs on **Chromium and WebKit** at both a `Mobile_Viewport` (≥360 px wide) and a desktop viewport, per 27.2. Autoplay-block and media-load-failure paths are simulated by denying media load in the test harness (27.7).
- **Property-based tests are optional** (fast-check via Vitest). The Correctness Properties section below defines the properties; `tasks.md` implements them as optional sub-tasks marked `*`. The example-based unit, integration, and e2e tests above are the required baseline.

## Key Tradeoffs

| Decision | Chosen | Alternative considered | Tradeoff |
|---|---|---|---|
| Storage | Supabase Storage | Vercel Blob | Blob needs no card on file and has a larger (5 TB) per-object ceiling with no pause behavior; Supabase Storage's 50 MB object cap still comfortably exceeds `Max_Upload_Bytes` (25 MB) and keeps storage and database on one vendor/one dashboard, simplifying setup and secret management — reversible: swap the `StorageAdapter` implementation (A2) |
| Storage | Supabase Storage | Cloudflare R2 | R2's free tier is larger and has no pause behavior, but requires a card on file to activate even free usage; Supabase Storage needs no card and shares the same project as the database |
| Database | Supabase Postgres | Neon Postgres | Neon's 1 GB/project (20 GB total), generous compute-hours, and no inactivity pause are attractive; Supabase chosen to keep storage and database on one vendor/one account (simpler setup, one pause risk to monitor and mitigate via A18 instead of two separate dependencies), at the cost of a smaller 500 MB free database and the 1-week pause risk that Neon's model does not share |
| Rate-limit store | Postgres table | Dedicated KV (Upstash) | One fewer free-tier account/dependency; slightly higher latency per check, acceptable at this traffic level |
| Media processing | Size-bounded Vercel function | Separate always-on worker | No extra infra to host; constrained to 300 s/2 GB/250 MB bundle, which the verified binary sizes and `Max_Upload_Bytes` fit inside |
| Clip source | FFmpeg `lavfi`-generated originals | Licensed stock horror clips | Zero licensing risk and fully reproducible via script; visually simpler than curated stock footage |
| Fonts | Nosifer + Atkinson Hyperlegible (OFL) | Paid/commercial horror fonts | No licensing cost or redistribution risk; Atkinson Hyperlegible is purpose-built for legibility at small sizes (22.6) |
| Email | Brevo (mock default) | Resend, SendGrid free tiers | Brevo's 300/day free plan with no required paid domain purchase for *sending* (though Gmail/Yahoo deliverability needs a verified domain) fits hackathon needs; mock-first keeps local dev credential-free |

## Correctness Properties

### Property 1: Server-computed duration gates publishing

For any pair of Greeting_Clip and Scare_Clip durations (whether from Template_Manifest entries or server-verified Upload measurements) and any added transition time, if their sum exceeds Max_Timed_Duration, publishing is rejected and no Card row is created; if the sum is at or below Max_Timed_Duration, publishing succeeds when all other validations pass.

**Validates: Requirements 4.7, 6.1, 6.2, 6.3**

### Property 2: Client-supplied duration is never trusted

For any publish request, regardless of what duration value (if any) the client includes in the request body, the persisted `timedDurationMs` equals the sum computed from server-side `media_assets.durationMs`/`Template_Manifest` values only.

**Validates: Requirements 6.3**

### Property 3: Only Safe_Media reaches playback or publishing

For any Slot referencing a media asset, that asset is servable by Preview, Recipient_View, or Judge_Demo, and is eligible to be referenced by a published Card, only if its `status` is `safe`.

**Validates: Requirements 12.4, 12.5, 12.6**

### Property 4: Audio attenuation converges within enforced bounds

For any clip with an audio track and any measured integrated loudness, true peak, and short-term loudness, after the Media_Pipeline's attenuation pass the resulting true peak is at or below Peak_Cap, and for any Scare_Clip paired with a Greeting_Clip that also has audio, the resulting integrated loudness is at or below the Greeting_Clip's integrated loudness plus the configured offset, and the resulting short-term loudness is at or below Short_Term_Limit.

**Validates: Requirements 13.2, 13.3, 13.4**

### Property 5: Unmeasurable or unenforceable audio never plays unprocessed

For any clip where loudness cannot be measured or the enforced limits cannot be verified after processing, the clip is either marked `audioSilent = true` with its audio track stripped, or the Upload is rejected — in neither case is an unverified audio track marked `safe`.

**Validates: Requirements 13.5**

### Property 6: Expiry is enforced on every read, independent of cleanup

For any Card and any request time at or after that Card's `expiryAt`, a request for the Card or its media is refused, regardless of whether the Cleanup_Job has run since that Card expired.

**Validates: Requirements 16.2**

### Property 7: Purged cards retain only the documented minimal fields

For any Card whose media has been deleted by the Cleanup_Job, the remaining persisted record contains only the token, publish timestamp, Expiry_Time, and expired flag, and no content fields (recipient name, occasion, opening text, final message, sender display name).

**Validates: Requirements 16.5, 17.1**

### Property 8: Cleanup never touches Template or Judge_Demo assets

For any Cleanup_Job run, no file under the Template_Manifest's declared paths or under the Judge_Demo bundled-asset paths is deleted, regardless of how many expired or abandoned Cards are processed in that run.

**Validates: Requirements 17.3**

### Property 9: Duplicate email requests within the idempotency window are deduplicated

For any Card and recipient address, and any two send requests for that pair submitted within the configured idempotency window (or sharing the same idempotency key), at most one email is dispatched to the provider, and the second request's returned status equals the first request's stored status.

**Validates: Requirements 20.6**

### Property 10: Rate limits are enforced per scope independent of request origin

For any sequence of requests to signed-URL issuance, publishing, or email sending from a given client address, once the configured limit for that scope and window is reached, every further request in that window and scope receives an HTTP 429 response with an English retry message, and no further side effect (URL issuance, publish, or send) occurs for that request.

**Validates: Requirements 20.7, 20.8, 21.2, 21.3**

### Property 11: Overlay_Text position is invariant under re-render at the same viewport

For any stored fractional position and any Video_Frame rectangle, computing the rendered pixel position twice from the same inputs yields the same pixel position, and converting that pixel position back to fractions and re-rendering reproduces the original visible placement.

**Validates: Requirements 3.5, 3.6**

### Property 12: Overlay_Text placement stays within safe bounds after any move

For any sequence of drag, touch, or arrow-key moves applied to Overlay_Text, the resulting stored fractional position, when rendered against any Video_Frame size, keeps the full text bounding box within the configured safe-bounds inset of that frame.

**Validates: Requirements 3.7**

### Property 13: Indistinguishable responses for invalid tokens

For any string that is not a valid, existing Card token, whether it is syntactically malformed or syntactically valid but unassigned, the response status code and body shape returned by the Card-fetch route are identical.

**Validates: Requirements 15.6**

### Property 14: Token entropy and uniqueness

For any number of Cards published by the system, every generated Card_Link token is derived from at least 128 bits of cryptographically secure randomness, and no two Cards share the same token.

**Validates: Requirements 15.1**

### Property 15: Card reopening always starts sealed

For any published, non-expired Card and any number of prior opens, requesting the Card_Link again renders the Sealed_Letter state before any media playback begins.

**Validates: Requirements 8.8**

## Occasion Themes, Animated Cards and the Card Fly-In (Requirements 35 to 40)

### Recipient flow per Template_Kind

```mermaid
flowchart TD
  E[Theme_Envelope + Envelope_Hint] -->|Open Letter tap: sound on| K{Template_Kind}
  K -->|card| L[Letter rises, envelope lies down]
  L --> C[Animated_Card with opening text]
  C -->|Wish| F[Final_Card]
  C -->|Dread| B[Burn_Transform: text bleeds, paper burns in patches]
  B --> J[Card_Jumpscare ~1 s]
  J --> D[Dark letter, a few seconds]
  D --> F
  K -->|video or Upload| Y[Card_Fly_In: card flies to the screen]
  Y --> G[Greeting_Clip inside the card frame]
  G -->|Wish| F
  G -->|Dread| T[Designed transition] --> S[Scare_Clip, same scene in the dark] --> F
```

### Data

- `templates/manifest.json` version 3: one entry per occasion and Mood with `kind: "video" | "card"`. Video entries keep `greeting` and `scare` clips. Card entries carry `card: { theme, durationMs, transitionMs }` and no file. `lib/templates.ts` stays the only reader and adds `templateFor(occasion, mood)`.
- `cards` keeps the Slot columns. A card greeting stores `{ kind: "template", templateId }`, and the server takes its duration from the manifest (6.1).
- Occasion IDs become `christmas | halloween | congrats | custom`. `anniversary` and `birthday` were removed on 2026-12-01 (35.1). The local and Supabase card rows are cleared in development.
- Six Templates: `christmas-wish`, `christmas-dread`, `halloween-wish` and `halloween-dread` are `card`; `congrats-wish` and `congrats-dread` are `video`. Every card letter has `durationMs: 6000` (36.2).

### Player

- The Player state machine gains the scenes `envelope`, `flyIn`, `card`, `burn`, `cardScare` and `darkLetter` next to `greeting`, `transition`, `jumpscare` and `final`. It stays one pure reducer shared by Preview, Recipient_View and Judge_Demo.
- `AnimatedCard` renders a theme (`christmas`, `halloween`) from layered SVG and CSS: paper, decoration, falling particles and Overlay_Text. Each theme has Wish art and Dread art; the Halloween Dread card has its own Card_Jumpscare (a carved jack-o'-lantern) and dark letter. The Burn_Transform uses an SVG turbulence mask whose threshold grows over time, so the burn spreads in irregular patches with a glowing edge. Since Requirement 41 the Dread phases run after the Ritual in the order Card_Jumpscare, bleed, burn, dark letter (see "Rituals" below).
- `CardFrame` wraps the video for the Card_Fly_In: a scale and translate from the envelope to the screen, with no tilt input.
- Sound effects are short original files in `public/sfx/`, measured by the loud-fixture tooling and kept within the Peak_Cap and the Short_Term_Limit.

### Dread Creator decoration (31.8 to 31.10)

- `TypingCritters` measures the caret with a mirror element and drops one creature from just below the typed letter. The layer is `aria-hidden`, ignores the pointer and is not rendered under Reduced_Motion.

### Assets

- Banner pictures and video plates come from Canva images generated by the team. Each Dread picture uses its Wish twin as the reference.
- Each Theme_Envelope is one Canva illustration of an envelope back (`public/mood/envelope/<theme>.webp`) with the occasion's motifs on the border and the flap: pumpkins, gravestones and bats for Halloween, gifts and pine trees for Christmas. The seal and the name are drawn over it, sized from the envelope width. The same picture is the pocket the letter rises from. An occasion without its picture yet falls back to the CSS envelope.
- Video Templates are built by `scripts/generate-template-clips.ts` from layered plates with ffmpeg (parallax, particles, light), then measured and checked by `npm run check:templates`.

### Delivery order

1. Christmas and Halloween (card in both Moods; Halloween Dread changed from video to card on 2026-12-01).
2. Congrats video Templates in both Moods, which also cover the fly-in. (Anniversary and Birthday were dropped on 2026-12-01.)
3. Landing banners for Christmas, Halloween and Congrats.

### Tradeoffs

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Animated card | Browser-drawn SVG and CSS | Pre-rendered video | Sharp at any size, small, the Sender's text burns with the paper |
| Fly-in | Scale and translate, no tilt | Gyroscope or camera AR | No permission prompt, works on every device (team decision) |
| Sound | On with the Open Letter tap | Start muted | Team decision 2026-12-01; mute stays visible |

## Rituals (Requirements 41 to 44)

Every Card gets one Ritual between the greeting and the ending. The Player stops, shows a small task for the occasion, and waits. Nothing plays while it waits. Wish turns the gesture into a warm Reward. Dread turns it into a Fake_Out, asks for a second gesture, and starts the scare inside that second gesture.

### Flow

```mermaid
flowchart LR
  S[Envelope] -->|Open Letter| G[Greeting: video or letter]
  G --> R[Ritual: waits for the recipient]
  R -->|Wish: gesture| W[Reward] --> F[Final card]
  R -->|Dread: gesture 1| D[Fake-out]
  D -->|gesture 2, scare starts inside it| X[Scare] --> F
  G & R & D & X -.Skip.-> F
```

### Rituals per occasion

`ritualFor(theme)` in `lib/rituals.ts` picks the Ritual_Kind. `custom` uses the `congrats` theme, so it gets the popper. The Ritual follows the occasion even when the Sender uploaded the clips (41.14).

| Occasion | Ritual_Kind | Gesture (main control name) | Wish Reward (`RITUAL.rewardMs`) | Dread Fake_Out (`RITUAL.fakeoutMs`) | Dread second control, then the scare |
|---|---|---|---|---|---|
| Christmas | `unwrap` | Drag across the paper to tear it, or click, tap, Enter or Space ("Unwrap the gift") | Golden light spills out of the open gift | The box lid opens on darkness | "Look inside": the Card_Jumpscare lunges, the words bleed into the Ghost_Text, the paper burns black, the dark letter |
| Halloween | `knock` | Knock `RITUAL.knocks` (3) times; each click, tap, Enter or Space is one knock ("Knock on the door") | A friendly ghost with a candy basket says "Trick or treat!" | The door creaks open on an empty hallway | "Close the door": the carved jack-o'-lantern lunges, the bleed, the burn, the dark letter |
| Congrats, Something else | `popper` | Drag the string down, or click, tap, Enter or Space ("Pull the popper") | Confetti | The popper fizzles "pfft" and one streamer droops | "Pull it again": the Scare_Clip starts |

Sound effects for the Ritual are `tear`, `knock`, `creak`, `pop`, `chime` and `fizzle`, next to the existing `open`, `whoosh`, `burn` and `sting`. Each is under 3 s and within the Peak_Cap and the Short_Term_Limit (41.16, 39.2), generated by `scripts/generate-sfx.ts` (`npm run sfx:generate`).

### Timed_Duration

```
Wish:  greeting + RITUAL.rewardMs
Dread: greeting + RITUAL.fakeoutMs + scare
       scare = Scare_Clip + LIMITS.transitionAddedMs   (video Template or Upload)
       scare = card.transitionMs                        (Animated_Card)
```

The time the Recipient takes to act is not counted. It is user-paced, and the Player shows a frozen frame or the resting letter with no media playing. Every Animated_Card letter is 6 s (`card.durationMs = 6000`), so the Christmas Dread card totals 6000 + 1500 + 6000 = 13.5 s.

One helper, `lib/cards/duration.ts`, computes this sum. It is pure and has no `server-only` import, so the client can use it. It reads `LIMITS` from `lib/config.ts` and `ritualAddedMs(mood, ritual)` from `lib/rituals.ts`. Three callers use it, so their numbers always agree (41.18):

| Caller | Use |
|---|---|
| `POST /api/cards` (`lib/cards/service.ts`) | Computes the total from manifest and `media_assets.durationMs` values and rejects anything over 30 s (6.1 to 6.3) |
| Creator duration meter | Shows the same total while the Sender edits (4.6, 6.4) |
| `npm run check:templates` (`lib/templates-check.ts`) | Fails a Template whose total is over 30 s (24.3) |

### State machine changes

`components/player/player-machine.ts` stays one pure reducer.

- `Scene` gains `"ritual"`. `PlayerState` gains `ritual: RitualKind | null`, set by `playerStateFor(hasScare, kind = "video", ritual = null)`. With `ritual = null`, every existing transition and test is unchanged.
- `cardFrom` becomes `"start" | "scare" | "afterRitual"`.
- New event `LETTER_ENDED`: in scene `card` with `cardFrom: "start"` and a Ritual set, go to `ritual`. Otherwise it is ignored, and the card keeps running to `CARD_ENDED` as before.
- New event `RITUAL_DONE` (scene `ritual` only): Wish goes to `final`; Dread video goes to `jumpscare`; Dread card goes to `card` with `cardFrom: "afterRitual"`, which runs the Card_Jumpscare, the bleed, the burn and the dark letter, then `CARD_ENDED`.
- `GREETING_ENDED` with a Ritual set goes to `ritual` with `transitioning: false`.
- `TRANSITION_START` is ignored when a Ritual is set, so the end of the greeting and the Ritual wait look the same in both Moods (41.3).
- `SKIP` works from `ritual`. `CONTINUE` after a broken greeting goes to `ritual` when one is set.
- `OPEN_AT_SCARE` (the Jumpscare preview) bypasses the Ritual, as before (41.15).
- `RESET` keeps the Ritual. `scenePlaysMedia("ritual")` returns `null`.

```mermaid
stateDiagram-v2
    [*] --> sealed
    sealed --> greeting: OPEN (video)
    sealed --> card: OPEN (letter, cardFrom start)
    greeting --> ritual: GREETING_ENDED
    card --> ritual: LETTER_ENDED
    ritual --> final: RITUAL_DONE (Wish)
    ritual --> jumpscare: RITUAL_DONE (Dread video)
    ritual --> card: RITUAL_DONE (Dread card, cardFrom afterRitual)
    jumpscare --> final: SCARE_ENDED
    card --> final: CARD_ENDED
    ritual --> final: SKIP
    sealed --> jumpscare: OPEN_AT_SCARE (video preview)
    sealed --> card: OPEN_AT_SCARE (card preview, cardFrom scare)
```

### DOM contract

Ritual components live in `components/player/rituals/`: one shell plus one component per Ritual_Kind. Props: `mood`, `reduced`, an optional `sfx(name)` and `onDone()`. Wish calls `onDone` from a timer after the Reward. Dread calls it synchronously inside the second control's click handler. Steps are `wait`, `reward`, `dud` and `again`. Tests rely on these hooks:

| Hook | Element and rule |
|---|---|
| `data-testid="ritual"` | Root `<div class="ritual ritual-{kind}" data-ritual="{kind}" data-step="{step}">`. No mood attribute and no mood-dependent text before the first gesture (41.3) |
| `data-testid="ritual-action"` | Main `<button type="button">`, focused on mount, at least 44 px, English name. A click, tap, Enter or Space counts once (41.7, 41.8) |
| `data-testid="ritual-again"` | Dread second `<button type="button">` at step `again`, which takes focus (41.5) |
| `data-testid="ritual-hint"` | `<p>` shown after `RITUAL.hintAfterMs` with no action, at steps `wait` and `again` (41.10) |
| `role="status"` | Live region announcing progress, for example "Knock 2 of 3." (41.11) |

The Ritual renders inside the Player stage, above the frozen video or the resting letter, and below the Player controls, so Mute and Skip to Message stay visible (41.12). Reduced motion keeps the same steps with opacity-only changes (41.13).

### iOS and gestures

- iOS Safari allows playback with sound only inside a user activation. The scare video was already unlocked in the Open Letter tap, and the Dread second control calls `onDone` synchronously, so the Player dispatches `RITUAL_DONE` and calls `play()` on the scare video inside the same click handler. No timer sits between the gesture and `play()`.
- Drags use pointer events with `setPointerCapture` and `touch-action: none`. A drag completes on `pointerup` past `RITUAL.dragThresholdPx`, never on `pointermove`, because a move is not a user activation. A shorter drag springs back. A completed drag sets a flag so that the `click` the browser fires next is ignored and the gesture counts once (41.9).

### Ghost_Text

- `ghostTwin(text, theme, recipientName)` in `lib/cards/ghost.ts`, with `GhostTheme = "christmas" | "halloween" | "congrats"`.
- Rule-based and pure: no AI, no network and no randomness, so the same input always gives the same line. It keeps the recipient name, is never empty, and is at most `TEXT_LIMITS.openingText` characters (42.1 to 42.4).
- It is derived when needed from the stored opening text, theme and recipient name. There is no column and no migration (42.8).
- Shown only in the Dread Creator, under the opening text, and in Dread Animated_Card playback, in the bleed and on the dark letter. The Envelope, the email, the page title and the Link_Preview_Image never receive it, and Wish cards never compute it (42.5 to 42.7).

### Hold_To_Seal and the haunted Dread Creator

- Pointer down on "Seal & publish" starts a `CREATOR.holdToSealMs` hold. A ring around the button fills from wax color to blood red. Releasing early empties the ring and shows "Keep holding to seal". A second click within 3 s of that message publishes. Enter or Space publishes at once. The accessible name stays "Seal & publish" in every state (43.1 to 43.5).
- The rest of the costume is decorative: a spider cursor (the Overlay_Text drag handle keeps its grab cursor), ink that bleeds from the focused field, and a cracked-phone frame around the Preview. All are hidden from assistive technology and none changes the Video_Frame. Errors use the Dread voice and still name the cause and the next step. No horizontal scroll at 360 px. Under reduced motion the cursor, ink and frame stay static, and the ring still shows progress (43.6 to 43.11).
- The Wish Creator does not change (43.12).

### The judges' letter (`/demo`)

`/demo` plays the Christmas Dread Animated_Card addressed "For the Kiroween judges" from "the Wish & Dread team". The opening text is "Merry Kiroween, judges!" and the final message is a sincere thank-you. It uses the Christmas Theme_Envelope with twist-free wording, runs the unwrap Ritual, creates no Card row, ignores the Expiry_Time and is controlled only by `DEMO_ENABLED` (Requirement 44). It replaces the sample greeting in the Judge demo flow above (18.2).

### Tradeoffs

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Where the Ritual sits | After the greeting, before the ending | Replace Open Letter with the Ritual | Open Letter stays the one identical, twist-free tap that turns sound on and unlocks both clips (8.3, 39.1). After the greeting, the Recipient already trusts the card, and the Dread second gesture gives the scare its own user activation |
| When the scare starts | Inside the second gesture's handler | A timer after the Fake_Out | iOS blocks playback with sound outside a user activation; the Recipient also causes the scare, which is the joke |
| Ritual time in the Timed_Duration | Only the fixed Reward or Fake_Out | An estimate of the Recipient's wait | The wait is user-paced and nothing plays, so the 30 s budget (6.2) still measures what the Recipient watches |
| Halloween Dread | Animated_Card with a carved jack-o'-lantern and a dark letter | A new dark video pair | Matches the Halloween Wish letter, so the twin reads as the same letter turning; no new video to make, measure and license; the bleed can show the Ghost_Text |
| Ghost_Text | Rule-based twin, derived on demand | An editable Ghost_Text column | No migration, no extra field for the Sender, deterministic tests, and no Sender text that could reach the Envelope or the email. Cost: the Sender cannot reword it |

## Spirit board and Hand_Scare (Requirements 45 to 48)

A Dread card no longer plays its Template clips or a Dread Ritual. The stored Slots stay, so publishing and the 30-second check are unchanged (47.6). Wish cards keep their Ritual and Reward (47.8).

```mermaid
flowchart TD
  E[Envelope, identical to Wish] -->|Open Letter tap, sound on| R[Refusal: seal holds, envelope shudders, candle gutters]
  R --> B[Spirit_Board with the Spirit_Clue]
  B -->|wrong letter| W[Planchette slams, candles die, SPIRIT.silenceBeforeScareMs of silence]
  B -->|whole word right| T[Seal cracks, letter rises for SPIRIT.tooEasyHoldMs]
  W --> HW[Hand_Scare kind wrong]
  T --> HT[Hand_Scare kind tooEasy]
  HW --> MW["Wrong, name." + Ghost_Text]
  HT --> MT["Did you really think it would be that easy, name?" + Ghost_Text]
  MW -->|Try again, faster scare| B
  MW -->|Read the letter| F[Final_Card: Prank someone else]
  MT -->|Read the letter| F
```

Data: `cards.spirit_word` varchar(12) and `cards.spirit_clue` varchar(80), nullable, Dread only (migration `drizzle/0003_card_spirit.sql`). `parsePublishInput` normalizes and validates them; `publishCard` stores `spiritDefaults(senderName, word, clue)` from `lib/cards/spirit.ts`, with an empty sender name for anonymous cards so the default never reveals a hidden sender. `toPlayable` returns `spirit: { word, clue }` for Dread (applying the same default to older rows) and `null` for Wish. Cleanup clears both columns with the other message fields. The judge demo uses "KIRO". Timings live in `SPIRIT` in `lib/config.ts`.

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Where the word is stored | Two nullable columns on `cards` | A JSON column, or derive from the sender name only | Plain columns are easy to clear on expiry and validate with varchar limits; the Sender can choose the word |
| Default word | Sender name if 3 to 12 letters, else "BOO" | Always require a word | Publishing stays possible with no new required field; anonymous cards never use the name |
| Old Dread Slots | Kept and validated as before | Drop them | No change to publish, uploads or the 30-second rule; reversible if the clips return |
| Safety | Gore, shake and hidden Skip allowed during the Hand_Scare; flash and audio limits kept | Keep the stylized rule | Team decision for a real scare; the flash limit protects against seizures and the audio cap against hearing damage (48.3, 48.4) |

## Gift box (Requirements 49 to 51)

The envelope and the sealed letter screen are replaced by a gift box with a card on top. Before "Open the box" the markup is the same for both Moods (49.3): the Gift_Box component receives the mood but renders no mood attribute or mood-dependent text while its stage is `closed`. The Wish Rituals are no longer played; the box opening is the Wish gesture. The server, the publish rules and the 30-second check are unchanged.

```mermaid
flowchart TD
  C["Gift_Box closed, Box_Card on top (identical in both Moods), --box-light 0.55"] -->|Open the box, sound on| M{Mood}
  M -->|wish| WO[Lid lifts, light spills, --box-light to 1]
  WO --> WS["Occasion surprise for BOX.wishSurpriseMs"]
  WS --> WF[Final_Card: Make your own card]
  M -->|dread| L["Locked: shudder and lock click for BOX.lockedMs"]
  L --> P[View moves onto the lid, paper peels and burns away]
  P --> B[Lid_Board with the Spirit_Clue]
  B -->|Miss 1| M1["scratch + thud, --box-light 0.35, shake, a few letters bleed"]
  M1 --> B
  B -->|Miss 2| M2["rattle + knocking, --box-light 0.15, red ribbon, half the text is Ghost_Text"]
  M2 --> B
  B -->|Miss 3| M3["SPIRIT.silenceBeforeScareMs of silence, --box-light 0.03"]
  M3 --> HW[Hand_Scare kind wrong bursts out of the box]
  B -->|whole word right, any try| R["Lock opens, lid lifts, Box_Card for SPIRIT.tooEasyHoldMs"]
  R --> HT[Hand_Scare kind tooEasy]
  HW --> MW["Wrong, name. + Ghost_Text"]
  HT --> MT["Did you really think it would be that easy, name?"]
  MW -->|Try again: Misses reset, faster hand| B
  MW -->|Read the letter| DF[Final_Card: Prank someone else]
  MT -->|Read the letter| DF
```

### `--box-light` steps

The Player root sets `--box-light` (0 to 1) and the background derives its amber glow and charcoal from it, so one number drives the mood of the room. Values come from `BOX` in `lib/config.ts`.

| Moment | `--box-light` | Source |
|---|---|---|
| Closed box, both Moods | 0.55 | `BOX.startLight` |
| Wish lid lifts | to 1 | `BOX.openLight` |
| Dread Miss 1 | 0.35 | `BOX.missLight[0]` |
| Dread Miss 2 | 0.15 | `BOX.missLight[1]` |
| Dread Miss 3, before the Hand_Scare | 0.03 | `BOX.missLight[2]` |
| Dread "Try again" | back to 0.55 | `BOX.startLight` |

Components: the GiftBox component in `components/player/box/` (stages `closed`, `opening`, `open`, `locked`, `board`, `burst`, driven by `misses`) and the SpiritBoard with `variant="lid"`, `lives` and `onMiss`, rendered inside the lid panel. The contract is in the "Gift box sprint" section of `rituals-contract.md`.

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Sealed screen | Gift box with a card on top | Keep the envelope | A box can lock, rattle and burst, so the trap and the misses have a physical home |
| Tries | 3 Misses, no visible counter | Scare on the first wrong letter | The rising dread across misses is the costume; a counter would break the spell |
| Light | One CSS variable on the Player root | Separate background images per step | One value, smooth transitions, reduced motion only changes opacity |
| Server | Unchanged duration and publish rules | Recompute for the box flow | Box playback is shorter than the stored upper bound, so the 30-second cap still holds |

## Wooden box and the lying demon (Requirements 52 to 54)

The paper gift box and the lid board are replaced. Every card starts on one Candle_Table (`components/player/box3d/Table.tsx`, two candles as key lights) with a 3D Wood_Box (`components/player/box3d/WoodBox.tsx`, three.js, loaded with `next/dynamic` and `ssr: false`) and the Box_Card on its lid. The closed scene is identical in both Moods (52.3). A Dread box needs a key: the Key_Modal (`components/player/key/KeyModal.tsx`) starts `locked`, the Recipient summons the demon, the demon spells the Spirit_Word backwards on the table SpiritBoard (`entry="after-demon"`, `demonWord`), and the Recipient's N letters decide the outcome. The server, the publish rules and the 30-second check are unchanged.

```mermaid
flowchart TD
  C["Candle_Table + Wood_Box closed, Box_Card on the lid (identical in both Moods), --box-light BOX.startLight"] -->|Open the box, sound on| M{Mood}
  M -->|wish| WO["Lid swings open, creak, warm light, --box-light to BOX.openLight"]
  WO --> WS["Realistic surprise for BOX.wishSurpriseMs (snow and star / candy and ghost / confetti)"]
  WS --> WF[Final_Card: Make your own card]
  M -->|dread| L["Lid jolts, lock click for BOX.lockedMs, gloom to about 0.3 over 2 s"]
  L --> KL["Key_Modal locked: This box needs a key., blurred disabled input, Summon the demon"]
  KL -->|Summon the demon| B["Spirit_Board on the Candle_Table, Spirit_Clue, two blood hints"]
  B --> DS["Demon_Spelling: Spirit_Word reversed, about 900 ms per letter, entry strip locked"]
  DS --> BE[Board_Entry: Recipient enters N letters]
  BE -->|"value != word (the reversed word is the trap)"| W["--box-light 0.03, silence SPIRIT.silenceBeforeScareMs, lid bursts"]
  BE -->|value == word| KU["Key_Modal unlocked: input enabled and focused, Open the box"]
  KU -->|key != word| W
  KU -->|key == word| R["Lid swings open, Box_Card rises with the opening text for SPIRIT.tooEasyHoldMs"]
  W --> HW["Hand_Scare kind wrong"]
  HW --> MW["Wrong, name. + Ghost_Text, ONLY Try again"]
  MW -->|Try again: fresh board, demon spells again, faster hand| B
  R --> HT[Hand_Scare kind tooEasy]
  HT --> MT["Did you really think it would be that easy, name? ONLY Read the letter"]
  MT --> DF[Final_Card: Prank someone else]
```

### Player scenes

| Scene | Mood | Shows | Leaves on |
|---|---|---|---|
| `box` | both | Table + WoodBox `closed`, `open-box` | "Open the box" |
| `opening` | wish | WoodBox `opening`/`open`, light to 1 | `onOpened` after `BOX.wishSurpriseMs` → `final` |
| `locked` | dread | WoodBox `locked`, light falls to about 0.3 | `onOpened` after `BOX.lockedMs` → `keyLocked` |
| `keyLocked` | dread | KeyModal `locked` over the table | `key-summon` → `board` |
| `board` | dread | SpiritBoard `variant="table"`, `entry="after-demon"`, WoodBox dimmed behind | `onEntered(value)` → `keyOpen` or wrong |
| `keyOpen` | dread | KeyModal `unlocked` | submit → `lettered` or wrong |
| `lettered` | dread | WoodBox `lettered` for `SPIRIT.tooEasyHoldMs` | HandScare `tooEasy` |
| wrong | dread | light 0.03, silence, WoodBox `burst`, HandScare `wrong` | ImpactOverlay "Try again" → `board` |

Controls: Wish keeps Mute and Skip to Message. Dread shows Mute only (no Skip anywhere, 54.18), hidden during the Hand_Scare. The ImpactOverlay gets a prop that hides "Read the letter" after kind `wrong`; it already hides "Try again" after kind `tooEasy`. The KeyModal portals to `body` at z-index 950, below the HandScare at 1000. The old GiftBox and the lid board stay compiling but are unreachable from the Player.

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Box | three.js Wood_Box with PBR wood and a photo-based 2D fallback | Keep the paper gift box | A carved, candlelit object reads as real and fits the spirit board on the same table |
| Trap | The demon spells the key reversed; the hints say not to trust it | Three Misses on the lid board | One clever trap the Recipient can solve by thinking, and the failure is caused by trusting the demon |
| Retry | Only "Try again" after a wrong answer, no Skip in Dread | "Try again" and "Read the letter" | The final letter is the reward for solving the trap; Mute stays for comfort and the flash and audio limits stay (48.3, 48.4) |
| Key entry | Board first, then the Key_Modal | Type the key straight into the modal | The locked modal shows the goal at once; the board is the only way to unlock it |
| Server | Unchanged duration and publish rules | Recompute for the new flow | Recipient-paced steps are not counted, so the 30-second cap still holds |
