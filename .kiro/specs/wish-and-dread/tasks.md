# Implementation Plan: Wish & Dread

## Overview

Implementation language: **TypeScript** (Next.js App Router, Drizzle, Vitest, Playwright), as fixed by `design.md`. Work follows the brief's required order (Requirement 28.1): vertical slice, then editor/media/audio, then email/expiry/cleanup/demo/polish, then verification, then Kiro artifacts, then docs and handoff. Each task lists the requirement IDs it covers and a **Check** that proves it. Checkpoints run those checks. Property-based tests (from the design's Correctness Properties) are optional sub-tasks. The verification-scenario e2e tests (Requirement 27) are required.

Conventions:
- Check commands assume npm scripts created in task 1.1 (`npm run lint`, `typecheck`, `test`, `e2e`, `verify`, `check:templates`, `check:loud`, `check:kiro`).
- Tasks are marked complete only after the work is done and its Check passes (25.3).
- No task here publishes, deploys, uploads to YouTube, or submits to Devpost (26.6). Those are listed as outstanding in the docs.

## Tasks

- [x] 1. Vertical slice: Sealed_Letter, Template, reveal, persistent Card, opaque link
  - [x] 1.1 Scaffold the Next.js + TypeScript project
    - Create the Next.js App Router project with ESLint, strict TypeScript, Vitest, and Playwright config stubs in the repository root (`C:\Users\trant\OneDrive\Documents\GitHub\Kiroween2026`)
    - Add `lib/config.ts` (Max_Upload_Bytes 25 MB, Max_Timed_Duration 30000 ms, Peak_Cap -1.5, Short_Term_Limit -14, offset 0, abandonment 24 h, idempotency window 10 min, rate-limit windows, `DEMO_ENABLED`) and `lib/clock.ts` (override via `CLOCK_OVERRIDE_ISO`, ignored when `NODE_ENV=production`)
    - Add npm scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `e2e`, `migrate`, `verify`, `check:templates`, `check:loud`, `check:kiro`
    - Add a first `.gitignore` (ignores `.env`, `.env.local`, `.local-db/`, `.local-storage/`, keeps `.kiro` tracked) and a first `.env.example`
    - _Requirements: 16.4, 23.1, 23.2, 23.3, 23.6_
    - **Check:** `npm run lint && npm run typecheck && npm run build` exit 0; `git check-ignore .env .env.local` lists both; `git check-ignore .kiro` prints nothing

  - [x] 1.2 Add the database layer with Drizzle, PGlite (local) and Supabase Postgres (deployed)
    - Implement `db/schema.ts` per the design data model (`cards`, `media_assets`, `email_sends`, `rate_limit_counters`, `demo_sessions`)
    - Implement `db/client.ts` that selects PGlite (file-backed `.local-db/`) when `DATABASE_URL` is unset and Supabase Postgres otherwise, via the Supavisor transaction pooler with `prepare: false` (shared pooler does not support prepared statements in transaction mode)
    - Generate SQL migrations under `drizzle/` with `drizzle-kit`, applied against `DIRECT_URL` (Supabase direct connection), and implement `npm run migrate`
    - _Requirements: 23.4, 23.6, 14.6_
    - **Check:** delete `.local-db/`, run `npm run migrate`, then a Vitest smoke test inserts and reads a `cards` row (`npm run test -- db`)

  - [x] 1.3 Implement the storage adapter (local filesystem + Supabase Storage)
    - Define `lib/storage/adapter.ts` with `createUploadTarget`, `confirmUpload`, `readSignedUrl`, `delete`
    - Implement `LocalStorageAdapter` (writes under `.local-storage/`, no public path) and `SupabaseStorageAdapter` (private bucket, `createSignedUploadUrl`/`uploadToSignedUrl` for writes, `createSignedUrl` for reads, bounded size at or under the 50 MB Free object cap, server-only service role key)
    - Select `SupabaseStorageAdapter` only when both `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set; otherwise use `LocalStorageAdapter` (zero-credential path). When `NODE_ENV=production` and either is missing, fail fast instead of silently using local storage. The Supabase adapter file imports `server-only` and the key is never `NEXT_PUBLIC_`-prefixed
    - _Requirements: 11.3, 11.4, 15.3, 21.1_
    - **Check:** `npm run test -- storage` covers the local adapter round trip (create, confirm, read, delete) and a size-bound rejection; the Supabase adapter is compile-checked and its live behavior is marked unverified until credentials exist

  - [x] 1.4 Generate the bundled Template clips, Template_Manifest, and manifest check script
    - Write `scripts/generate-template-clips.ts` that builds the greeting and scare clips with FFmpeg `lavfi` sources (via `ffmpeg-static`), no strobing above 3 flashes per second, no gore
    - Commit the generated clips under `templates/clips/` and write `templates/manifest.json`
    - Write `scripts/check-templates.ts` and `lib/templates.ts` (the only reader of the manifest)
    - The check script verifies existence, decodability, duration, audio limits, and Max_Timed_Duration, and exits nonzero with an English message naming the failed entry
    - _Requirements: 2.4, 2.5, 5.3, 5.7, 5.8, 24.1, 24.2, 24.3, 24.4_
    - **Check:** `npm run check:templates` exits 0; after temporarily editing a manifest duration, it exits nonzero and names the entry (covered by a Vitest test that runs it against a temp manifest)

  - [x] 1.5 Implement the shared Player state machine
    - Implement `components/player/player-machine.ts` as a pure reducer with states `sealed`, `greeting`, `transition`, `jumpscare`, `final`, `error` and the events from the design diagram (open, clip ended, skip, load error, continue, read message)
    - Start sound off; track muted/sound state; keep the machine free of DOM so Preview, Recipient_View, and Judge_Demo share it
    - _Requirements: 5.1, 5.4, 5.5, 8.3, 8.4, 9.1, 9.3, 9.4, 9.5, 9.6, 9.7_
    - **Check:** `npm run test -- player-machine` asserts every transition in the design diagram and that no state before `greeting` plays media

  - [x] 1.6 Build the Sealed_Letter UI and Player component
    - Build `components/player/Player.tsx` and `SealedLetter.tsx` (parchment, wax seal, ink, dark red accents, Open Letter button, twist-free copy "a personal greeting from Wish & Dread")
    - Render Greeting_Clip with Overlay_Text, transition, Scare_Clip, and an untimed Final_Card with the single "Prank someone else" action linking to the Creator
    - Provide Sound On, mute, and Skip to Message controls, keyboard reachable
    - _Requirements: 5.1, 5.2, 5.4, 5.5, 5.6, 8.1, 8.2, 8.3, 8.4, 8.7, 9.2, 9.8, 10.1, 10.4, 10.5_
    - **Check:** `npm run typecheck`; component test (`npm run test -- player-ui`) confirms the sealed screen contains no word "jumpscare", "horror", or "warning" and that no `<video>` has started before Open Letter

  - [x] 1.7 Implement the card service and API routes (Template-only publish)
    - `lib/cards/token.ts`: 16 random bytes from `crypto.randomBytes`, base64url
    - `POST /api/cards`: validate required fields, compute Timed_Duration from the manifest, persist the Card with `publishedAt` and `expiryAt = publishedAt + 7 days` using the Clock, return the token
    - `GET /api/cards/[token]` and `GET /api/cards/[token]/media/[slot]`: read-only, identical generic 404 for malformed and unknown tokens, Template clips served from the manifest
    - _Requirements: 1.5, 6.1, 6.3, 7.1, 7.7, 8.9, 15.1, 15.2, 15.6, 16.1_
    - **Check:** `npm run test -- cards-api` covers publish, fetch, and equal 404 status and body for malformed and unknown tokens; a repeated GET leaves the row unchanged

  - [x] 1.8 Wire the recipient route and a minimal Creator publish flow
    - `app/c/[token]/page.tsx` loads the card, renders the Player from a fresh sealed state on every load, and sets twist-free page title and social metadata
    - Minimal Creator page at `/` with recipient name, opening text, final message, Template for both Slots, Publish, and a link display
    - _Requirements: 7.1, 7.7, 7.8, 8.1, 8.8, 8.11, 10.5_
    - **Check:** `npm run build`; manual-free smoke test `npm run test -- recipient-route` renders the page for a seeded card and asserts the sealed state and metadata strings; no login, account, or admin route exists (7.8)

  - [ ]* 1.9 Write property and unit tests for the slice
    - **Property 13: Indistinguishable responses for invalid tokens**
    - **Property 14: Token entropy and uniqueness**
    - **Property 15: Card reopening always starts sealed**
    - **Validates: Requirements 15.6, 15.1, 8.8**

- [x] 2. Checkpoint - Vertical slice
  - Run `npm run lint && npm run typecheck && npm run test && npm run check:templates && npm run build`
  - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Editor, preview, uploads, media validation, and audio control
  - [x] 3.1 Build content entry and clip selection in the Creator
    - Fields: recipient name, occasion selector (birthday, anniversary, graduation, ceremony, job offer, custom), opening text, final message, optional sender name, anonymous option
    - Default text generated from name and occasion; user-edited fields are never overwritten
    - Per-Slot Template or Upload choice showing the manifest clip name and duration; changing one Slot leaves the other unchanged
    - English inline errors for empty required fields; publish blocked
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 2.1, 2.2, 2.3, 2.6_
    - **Check:** `npm run test -- creator-form` covers default text, edit preservation, empty-field errors, slot independence, and anonymity

  - [x] 3.2 Implement the text layout model (pure functions)
    - `lib/layout.ts`: Video_Frame rectangle from container and aspect ratio (excluding letterbox bars), fractions to pixels and back, `clampAndCommit` with a 4% safe inset, fixed 1% keyboard step
    - _Requirements: 3.5, 3.6, 3.7_
    - **Check:** `npm run test -- layout` covers letterboxed frames, edge clamping, and fraction round trip

  - [x] 3.3 Build the Overlay_Text editor interaction
    - Pointer-event drag for mouse and touch, arrow-key nudging on focus, and a non-drag alternative (X/Y position controls)
    - Re-render position on `ResizeObserver` and `loadedmetadata`
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7, 22.2, 22.3_
    - **Check:** `npm run test -- overlay-editor` simulates pointer drag, touch drag, and arrow keys; the Playwright drag check is part of task 7.4

  - [x] 3.4 Add Auto Style, Customize, final card styling, and fonts
    - Auto Style and Customize modes; Customize exposes font preset, size, color for Overlay_Text
    - Independent style and placement for the final message
    - Self-host Nosifer (display) and Atkinson Hyperlegible (UI) via `next/font/local`, body and control text at least 16 px
    - Record each font license in `docs/ATTRIBUTIONS.md`
    - _Requirements: 3.1, 3.2, 3.8, 3.9, 3.10, 10.1, 10.2, 10.3, 22.6_
    - **Check:** `npm run test -- text-style`; `npm run build` shows no external font requests (grep the build output for `fonts.googleapis.com` returns nothing)

  - [x] 3.5 Implement Jumpscare preview, Full preview, and duration display
    - Reuse the shared Player for both previews with the same layout, transitions, and audio rules; no email, no Card_Link
    - Show Timed_Duration against Max_Timed_Duration whenever either Slot changes; English excess error and blocked publish when over 30 s
    - Show processing status text ("does not yet reflect final playback") and the final-playback status after processing finishes
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 6.4, 13.6, 13.7_
    - **Check:** `npm run test -- preview` asserts the Preview renders through the same `Player` component, makes no network call to email or card routes, and shows the excess in seconds

  - [x] 3.6 Implement the rate-limit store and idempotency helpers
    - `lib/ratelimit.ts` using `rate_limit_counters` with an atomic upsert and increment; per-client hashed address keys; returns retry-after seconds
    - `lib/idempotency.ts` with the sha256 key from card id and recipient email hash
    - Limit unpublished uploads per client within a window
    - _Requirements: 20.6, 20.7, 21.2, 21.3, 21.4_
    - **Check:** `npm run test -- ratelimit` shows the (limit + 1)th request in a window is refused with a retry-after value and a new window resets the count

  - [x] 3.7 Implement upload signing, completion routes, and the client direct upload
    - `POST /api/uploads/sign` (rate limited, bounded by Max_Upload_Bytes and Allowed_Formats, creates a `media_assets` row) and `POST /api/uploads/complete`
    - Client uploader with percentage progress, processing state, English failure messages naming the cause, and retry that reuses the Slot's existing media row
    - Show Allowed_Formats, Max_Upload_Bytes, and duration limits next to each Slot
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 21.1, 21.2, 21.3_
    - **Check:** `npm run test -- uploads` covers oversize rejection at signing, HTTP 429 after the limit, and retry producing exactly one `media_assets` row for the Slot

  - [x] 3.8 Implement ffprobe validation in the Media_Pipeline
    - `lib/media/probe.ts` using `ffprobe-static`: actual container, codecs, duration, size from file content, ignoring extension and declared MIME
    - Decode check via `ffmpeg -v error -f null -`
    - Reject with English messages naming the failed check and corrective action for wrong type, malformed or undecodable file, oversize, or duration over Max_Timed_Duration
    - _Requirements: 12.1, 12.2, 12.3, 14.1_
    - **Check:** `npm run test -- probe` runs against small generated fixtures: valid MP4, valid WebM, a text file renamed `.mp4`, a truncated file, and a 31 s clip

  - [x] 3.9 Implement loudness measurement, attenuation, and silent fallback
    - `lib/media/measure.ts` (`ebur128=peak=true` parsing) and `attenuateToTargets` (loudnorm + alimiter, re-measure after)
    - Apply Peak_Cap to every clip including a silent-partner case; match Scare_Clip integrated loudness to Greeting_Clip plus offset; enforce Short_Term_Limit on the Scare_Clip
    - On measurement or enforcement failure, strip audio and set `audioSilent = true`
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 14.1_
    - **Check:** `npm run test -- loudness` asserts post-processing values meet the thresholds for generated loud tones and that a forced measurement failure yields a silent clip

  - [x] 3.10 Wire the process route with atomic persistence and retryable failure
    - `POST /api/media/process` (Node runtime, `maxDuration: 300`) and `scripts/process-media.ts` sharing one core module
    - Single atomic update of status, duration, measurements, and `audioSilent` on success; on any failure leave the row retryable and never mark `safe` or serve a partial file
    - Configure `outputFileTracingExcludes` so non-Linux `ffprobe-static` binaries are not bundled
    - Only `safe` media is served to Preview and Recipient_View
    - _Requirements: 12.4, 12.6, 14.2, 14.4, 14.5, 14.6, 14.7_
    - **Check:** `npm run test -- process-route` injects a failure mid-pipeline and asserts the row is retryable and the media route returns no file; `npm run build` succeeds with the tracing excludes

  - [x] 3.11 Enforce the 30-second limit and Safe_Media on publish
    - `POST /api/cards` recomputes Timed_Duration from `media_assets.durationMs` and manifest values, ignores any client value, rejects over 30 s with an English excess message and no Card row, and rejects any Slot not in `safe`
    - Support all four Template and Upload combinations
    - _Requirements: 4.7, 6.1, 6.2, 6.3, 12.5, 21.5_
    - **Check:** `npm run test -- publish-limits` covers a forged client duration, a 30.001 s total, an unsafe media reference, and a combination matrix; the browser scenarios are tasks 7.5 and 7.6

  - [x] 3.12 Add the Loud_Fixture and the loud-fixture check script
    - Generate `fixtures/loud-scare.mp4` with a script, deliberately above Peak_Cap, Short_Term_Limit, and the greeting loudness
    - `scripts/check-loud-fixture.ts` prints and writes before/after integrated LUFS, true peak, and short-term max, and exits nonzero if after-values break a threshold
    - _Requirements: 13.2, 13.3, 13.4, 13.8, 13.9_
    - **Check:** `npm run check:loud` exits 0 and writes the before/after table to `docs/evidence/loud-fixture.json`

  - [ ]* 3.13 Write property tests for text layout
    - **Property 11: Overlay_Text position is invariant under re-render at the same viewport**
    - **Property 12: Overlay_Text placement stays within safe bounds after any move**
    - **Validates: Requirements 3.5, 3.6, 3.7**

  - [ ]* 3.14 Write property tests for duration and Safe_Media gating
    - **Property 1: Server-computed duration gates publishing**
    - **Property 2: Client-supplied duration is never trusted**
    - **Property 3: Only Safe_Media reaches playback or publishing**
    - **Validates: Requirements 4.7, 6.1, 6.2, 6.3, 12.4, 12.5, 12.6**

  - [ ]* 3.15 Write property tests for audio attenuation
    - **Property 4: Audio attenuation converges within enforced bounds**
    - **Property 5: Unmeasurable or unenforceable audio never plays unprocessed**
    - **Validates: Requirements 13.2, 13.3, 13.4, 13.5**

- [x] 4. Checkpoint - Editor, media, and audio
  - Run `npm run lint && npm run typecheck && npm run test && npm run check:templates && npm run check:loud`
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Email, expiration, cleanup, Judge_Demo, error states, and polish
  - [x] 5.1 Implement the Email_Adapter with mock and Brevo implementations
    - `lib/email/adapter.ts`, `MockEmailAdapter` (default, writes to a stored mailbox, every message labeled "Local mock, not real email"), `BrevoEmailAdapter` (server-only API key, one recipient per call, treats non-2xx and timeout as failed)
    - Dev-only `/dev/mailbox` page that shows the label and stored messages (disabled in production)
    - _Requirements: 19.9, 20.1, 20.2, 20.3, 20.4, 20.5, 20.9, 20.10_
    - **Check:** `npm run test -- email-adapter` covers the mock label in UI and stored output, Brevo success, rejection, and timeout using a stubbed `fetch`; a search of `.next/static` after build finds no `BREVO_API_KEY` string

  - [x] 5.2 Build the email template, send route, and sharing UI
    - Fixed English HTML and plain-text template, escaped Sender values, subject "You have a surprise from [sender name]" or "You have a mystery letter", no sender name anywhere for anonymous cards, one button to the Card_Link, no media or twist
    - `POST /api/cards/[token]/email`: idempotency within 10 minutes, per-Card, per-client, and per-day limits, HTTP 429 with a retry time, accepted or failed record, no raw addresses in logs
    - Post-publish UI with Copy Link and Send by Email; recipient email required only for Send by Email; a failed send keeps the Card and Copy Link
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 7.6, 15.5, 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7, 19.8, 19.9, 20.4, 20.5, 20.6, 20.7, 20.8, 21.2, 21.3_
    - **Check:** `npm run test -- email-send` covers subjects, anonymity, escaping of `<script>` and header injection strings, duplicate send within the window, the (limit + 1) request returning 429, and provider failure leaving the Card intact

  - [x] 5.3 Enforce expiration on every read and add the expired page
    - Check `clock.now() >= expiryAt` in the card route, the media route, and the recipient page, independent of cleanup
    - Expired page text "This surprise has expired" with no link or call to action
    - _Requirements: 15.4, 16.2, 16.3, 16.4_
    - **Check:** `npm run test -- expiry` sets `CLOCK_OVERRIDE_ISO` to publish time + 7 days exactly and asserts card and media requests are refused and the page contains no anchor or button

  - [x] 5.4 Implement the Cleanup_Job and cron configuration
    - `GET /api/cron/cleanup` requires `Authorization: Bearer <CRON_SECRET>` (Vercel Cron issues GET); as its first step runs one real `SELECT`-class query against `demo_sessions` (Supabase free-plan pause mitigation, A18), then deletes media objects of expired Cards before clearing references, then reduces the row to token, publishedAt, expiryAt, and expired flag
    - Deletes unattached uploads older than 24 hours; never touches Template or Judge_Demo assets; a failed deletion is recorded and retried next run without stopping the batch
    - `vercel.json` daily cron within the Hobby limit with the path `/api/cron/cleanup`
    - _Requirements: 16.5, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7_
    - **Check:** `npm run test -- cleanup` covers missing and wrong secret, the keep-alive query running before the sweep, deletion order (object deleted before reference cleared), storage `delete` called for every object of an expired Card and every abandoned upload (via the adapter, local and a stubbed Supabase client), one injected failure with the rest completed, retry on the next run, and manifest files remaining on disk

  - [x] 5.5 Build Judge_Demo with the DEMO_ENABLED switch
    - `/demo` and `/api/demo/media/[slot]` use Template assets and a sample anniversary greeting through the shared Player; no Card row, no Upload, no expiry check
    - When `DEMO_ENABLED` is `false`, return an English unavailable page and response
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6_
    - **Check:** `npm run test -- demo` covers enabled, disabled, no `cards` insert, and operation with the clock advanced a year

  - [x] 5.6 Add error states and accessibility pass
    - Shared `AppError` shape and `<ErrorNotice>` with cause and next step; Player error state shows continue and read-message controls
    - Visible focus indicators, accessible names on all controls, no horizontal scroll at 360 px
    - _Requirements: 9.6, 9.7, 9.8, 10.4, 22.1, 22.2, 22.4, 22.5_
    - **Check:** `npm run test -- errors` and the axe-based Playwright run in task 7.12

  - [x] 5.7 Add visual polish: blood drip and reduced motion
    - Slow blood-drip on selected decorative details at scene mood changes, using CSS; under `prefers-reduced-motion: reduce` use static or opacity-only equivalents
    - Verify no flashing beyond 3 per second
    - _Requirements: 5.7, 8.5, 8.6_
    - **Check:** `npm run test -- motion` asserts the reduced-motion stylesheet branch removes keyframe animation; Playwright `reducedMotion: 'reduce'` run is part of task 7.12

  - [ ]* 5.8 Write property tests for expiry and cleanup
    - **Property 6: Expiry is enforced on every read, independent of cleanup**
    - **Property 7: Purged cards retain only the documented minimal fields**
    - **Property 8: Cleanup never touches Template or Judge_Demo assets**
    - **Validates: Requirements 16.2, 16.5, 17.1, 17.3**

  - [ ]* 5.9 Write property tests for idempotency and rate limits
    - **Property 9: Duplicate email requests within the idempotency window are deduplicated**
    - **Property 10: Rate limits are enforced per scope independent of request origin**
    - **Validates: Requirements 20.6, 20.7, 20.8, 21.2, 21.3**

- [x] 6. Checkpoint - Email, expiry, cleanup, demo, polish
  - Run `npm run lint && npm run typecheck && npm run test && npm run build`
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Build, test, and browser verification
  - [x] 7.1 Make lint, typecheck, and build clean and finalize `npm run verify`
    - Fix all lint and type errors; `verify` runs lint, typecheck, unit tests, and `check:templates`
    - _Requirements: 23.3, 27.1_
    - **Check:** `npm run verify && npm run build` exit 0

  - [x] 7.2 Write focused unit tests for duration, expiry, audio, and email idempotency
    - Consolidate and fill gaps so each of the four areas has named tests and a passing run
    - _Requirements: 6.1, 6.2, 16.2, 13.2, 13.3, 13.4, 20.6, 27.1_
    - **Check:** `npm run test -- --reporter=verbose` shows the named suites passing; output saved to `docs/evidence/vitest.txt`

  - [x] 7.3 Configure Playwright and the e2e harness
    - Projects: chromium and webkit, each at a mobile viewport (390×844) and a desktop viewport (1280×800); `webServer` starts the app with mock email, PGlite, local storage, and `CLOCK_OVERRIDE_ISO` controllable through a test-only endpoint
    - Helpers: mailbox reader, fixture paths, clock setter, media-failure route interception
    - Record in the report which browsers installed (`npx playwright install chromium webkit`)
    - _Requirements: 27.2_
    - **Check:** `npx playwright test --list` lists all four projects

  - [x] 7.4 E2E: anniversary scenario
    - Bundled clips, personal text, dragged Overlay_Text (mouse and touch), Jumpscare preview, publish, open in a separate browser context, mobile typography and placement, scene order, untimed Final_Card, "Prank someone else", fresh sealed state on reopen
    - _Requirements: 3.3, 4.1, 5.1, 5.4, 5.5, 8.4, 8.8, 10.4, 10.5, 27.3_
    - **Check:** `npx playwright test e2e/anniversary.spec.ts` passes on all four projects

  - [x] 7.5 E2E: all four Template and Upload combinations
    - Template/Template, Template/Upload, Upload/Template, Upload/Upload each published and played from a separate context
    - _Requirements: 2.2, 11.3, 12.4, 27.4_
    - **Check:** `npx playwright test e2e/combos.spec.ts` passes on all four projects

  - [x] 7.6 E2E: over-30-second rejection
    - Upload a clip pair whose sum exceeds 30 s; Creator shows the excess in seconds and blocks publish; a forged direct API call is rejected and no Card exists
    - _Requirements: 4.7, 6.2, 6.3, 12.3, 27.5_
    - **Check:** `npx playwright test e2e/duration.spec.ts` passes on all four projects

  - [x] 7.7 E2E: Loud_Fixture through Preview and Recipient_View
    - Upload the Loud_Fixture, wait for processing, assert measured values after processing meet the thresholds (or the clip is silent), and assert Preview and Recipient_View request the same processed media
    - _Requirements: 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 27.6_
    - **Check:** `npx playwright test e2e/loud-upload.spec.ts` passes on all four projects; evidence written to `docs/evidence/loud-e2e.json`

  - [x] 7.8 E2E: mute, Skip to Message, and media load failure
    - Sound starts off, Sound On and mute work, Skip stops playback and shows the Final_Card, an aborted media request shows the English error with continue and read-message controls
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 27.7_
    - **Check:** `npx playwright test e2e/controls.spec.ts` passes on all four projects

  - [x] 7.9 E2E: email flows
    - Named and anonymous send through the Mock_Mailbox, link opens the Card, anonymity holds in subject, body, and recipient view, duplicate submit sends one message, provider failure shows an error while Copy Link still works
    - Record that the Mock_Mailbox, not a real provider, was used
    - _Requirements: 7.3, 7.6, 19.2, 19.3, 19.4, 20.3, 20.5, 20.6, 27.8_
    - **Check:** `npx playwright test e2e/email.spec.ts` passes on all four projects

  - [x] 7.10 E2E: time travel past 7 days and cleanup
    - Publish a Card with uploaded media, advance the clock past 7 days, assert card page and media fail, expired page has no call to action, run cleanup with the secret and assert the correct objects are deleted and Template files remain
    - _Requirements: 15.4, 16.2, 16.3, 17.1, 17.3, 27.9_
    - **Check:** `npx playwright test e2e/expiry.spec.ts` passes on all four projects

  - [x] 7.11 E2E: Judge_Demo and the Demo_Switch
    - Demo plays through with the clock advanced past 7 days, creates no Card, and shows the unavailable page after `DEMO_ENABLED=false`
    - _Requirements: 18.2, 18.3, 18.4, 18.6, 27.10_
    - **Check:** `npx playwright test e2e/demo.spec.ts` passes on all four projects

  - [x] 7.12 E2E: responsive, keyboard, and reduced-motion checks
    - No horizontal scroll at 360 px on Creator and Recipient_View, main flows operable by keyboard only, axe scan with no serious violations, reduced-motion run
    - _Requirements: 8.6, 8.10, 22.1, 22.2, 22.4, 27.2_
    - **Check:** `npx playwright test e2e/a11y.spec.ts` passes on all four projects

- [x] 8. Checkpoint - Full verification
  - Run `npm run verify && npm run build && npx playwright test`
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Kiro workspace artifacts
  - [x] 9.1 Write steering files
    - `.kiro/steering/product.md`, `tech.md`, `structure.md` aligned with the actual repository and stack
    - File-scoped rules using `inclusion: fileMatch`: for example `media-pipeline.md` matching `lib/media/**`, `scripts/**`, and `templates/**`, and `player.md` matching `components/player/**`
    - _Requirements: 25.4_
    - **Check:** `npm run check:kiro` confirms each steering file exists, has valid front matter, and every path it mentions exists

  - [x] 9.2 Write the two Agent Skills
    - `.kiro/skills/wish-dread-media-qa/SKILL.md` and `.kiro/skills/wish-dread-release-check/SKILL.md`, frontmatter with `name` (matches folder name) and `description` per the Agent Skills format Kiro documents at https://kiro.dev/docs/skills/ (verify at the time of writing and cite it in `docs/KIRO_USAGE.md`)
    - Bodies name real scripts and how to invoke them: `npm run check:templates`, `npm run check:loud`, `npm run verify`, `npx playwright test`
    - _Requirements: 25.5_
    - **Check:** `npm run check:kiro` confirms frontmatter fields, folder-name match, and that every script and file path in each SKILL.md exists

  - [x] 9.3 Write the project custom agent
    - `.kiro/agents/` QA and release review agent, as Markdown with YAML frontmatter (or JSON), with `resources` for steering and `skill://` entries, `tools: ["read", "shell"]`, and `permissions.rules` limiting shell to the verify, test, and check commands; verify field names against https://kiro.dev/docs/custom-agents/configuration-reference/
    - _Requirements: 25.6_
    - **Check:** `npm run check:kiro` validates the agent file (frontmatter or JSON) against the fields in the official Kiro agent format and that referenced resources exist

  - [x] 9.4 Add the Hook
    - `.kiro/hooks/` hook that runs `npm run check:templates` when `templates/manifest.json` is saved (PostFileSave), with the direct command documented
    - _Requirements: 25.7_
    - **Check:** run `npm run check:templates` directly and confirm exit 0; `npm run check:kiro` validates the hook file's trigger, matcher, and command

  - [x] 9.5 Finalize `.gitignore` and `.env.example`
    - Ignore secrets and local data, keep `.kiro` tracked; `.env.example` lists every variable (`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BREVO_API_KEY`, `EMAIL_FROM`, `CRON_SECRET`, `DEMO_ENABLED`, `CLOCK_OVERRIDE_ISO`, and the config limits) with no values
    - _Requirements: 23.1, 23.2, 25.1_
    - **Check:** `npm run check:kiro` compares variables read in `lib/config.ts` against `.env.example` and fails on any missing or valued entry; it also fails if any `NEXT_PUBLIC_*` variable names the service role key or any client component imports `lib/storage/supabase-adapter`; `git check-ignore .kiro` prints nothing

  - [x] 9.6 Implement `scripts/check-kiro-artifacts.ts`
    - One script run by `npm run check:kiro` that performs the checks listed in tasks 9.1 to 9.5 and the presence of the three spec files
    - _Requirements: 25.1, 25.2, 25.3, 25.4, 25.5, 25.6, 25.7_
    - **Check:** `npm run check:kiro` exits 0; removing a referenced script path in a temp copy makes it exit nonzero (Vitest test)

- [x] 10. Checkpoint - Kiro artifacts
  - Run `npm run check:kiro && npm run verify`
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Documentation and submission materials
  - [x] 11.1 Write `docs/DEPLOYMENT.md`
    - Verified limits table with dates and URLs (copied from the design), stack and reversible-decision rationale, environment variables, commands (install, run, migrate, build, lint, typecheck, test, verify), `DEMO_ENABLED` switch and on-throughout-judging statement, expired-card retention, audio thresholds with enforcement method and Loud_Fixture before/after values and the digital-limit disclaimer, Brevo sender and domain requirement, upgrade trigger, setup steps, and the exact extent of real-email verification (or "unverified"); Supabase free-project pause risk and the A18 mitigation (daily cron keep-alive read, manual dashboard check and resume on the first morning of judging); service role key stays server-only
    - If deployment credentials are absent, list exact steps and the outstanding check
    - _Requirements: 13.9, 14.3, 16.6, 18.7, 20.11, 20.12, 23.3, 23.5, 23.8_
    - **Check:** every command in the file is run once or marked unverified; `npm run check:docs` (links and file paths exist, added to `scripts/check-kiro-artifacts.ts` or a small docs checker) exits 0

  - [x] 11.2 Write `docs/TEMPLATES.md`
    - Steps to replace clips, update the manifest, run `npm run check:templates`, regenerate with `scripts/generate-template-clips.ts`
    - _Requirements: 24.2, 24.5_
    - **Check:** follow the steps on a scratch copy of the manifest and confirm the check fails on a bad entry and passes after the fix

  - [x] 11.3 Write `docs/TEST_REPORT.md` from real results
    - Table per check: requirement IDs, command or scenario, expected, actual, evidence link; every unverified item labeled unverified; browsers and viewports tested and not tested
    - _Requirements: 23.7, 26.3, 27.1, 27.2, 27.3, 27.4, 27.5, 27.6, 27.7, 27.8, 27.9, 27.10_
    - **Check:** each "actual" cell comes from a run in this session or `docs/evidence/`; a script check confirms every requirement ID 27.1 to 27.10 appears

  - [x] 11.4 Write `docs/KIRO_USAGE.md`
    - For each of spec, steering, skills, agent, and hook: what Kiro did, demonstrating files, reproduction steps, and "configured only" or "exercised"
    - _Requirements: 25.8_
    - **Check:** every file path in the document exists (`npm run check:docs`)

  - [x] 11.5 Write `docs/JUDGE_GUIDE.md` and `docs/DEMO_SCRIPT.md`
    - Judge guide: demo URL placeholder, 60-second path, switch state, files to read first
    - Demo script: timed shot list under 3 minutes, working product within 15 seconds, one anniversary story, Kiro spec and Hook on screen, licensed audio and visuals, English subtitle plan
    - _Requirements: 18.7, 26.1, 26.5, 26.7_
    - **Check:** `npm run check:docs` sums the shot-list durations and fails if the total exceeds 180 s or the first product shot starts after 15 s

  - [x] 11.6 Write `docs/DEVPOST.md`
    - Costume Contest draft with labeled fields for live app URL, public GitHub URL, and public YouTube URL, each marked missing until provided; Kiro claims only from `docs/KIRO_USAGE.md`
    - _Requirements: 25.9, 26.4, 26.6_
    - **Check:** `npm run check:docs` confirms the three URL labels exist and every Kiro feature named is present in `docs/KIRO_USAGE.md`

  - [x] 11.7 Add `LICENSE` (MIT) and `docs/ATTRIBUTIONS.md`
    - MIT license text; attribution and license record for every bundled clip (original, generated by script), font (Nosifer and Atkinson Hyperlegible, OFL-1.1), and sound
    - _Requirements: 3.10, 24.6, 26.1, 26.2_
    - **Check:** `npm run check:docs` confirms each file in `templates/clips/` and each font file has an attribution entry

  - [x] 11.8 Write `README.md`
    - Product summary, exact local run command, verified URLs, files to read first, passing e2e checks, remaining external setup, Mermaid architecture diagram, links to each doc
    - _Requirements: 23.3, 23.9, 26.1, 26.7_
    - **Check:** `npm run check:docs`; the run commands in the README are executed once from a clean clone state or marked unverified

- [ ] 12. Optional stretch: AI-assisted jumpscare concept builder
  - [ ]* 12.1 Add an AI concept suggestion endpoint with a non-AI fallback
    - Suggest a jumpscare concept and final message from occasion and recipient details; when no AI credential is set or the call fails, return curated static suggestions so the Creator stays fully usable
    - Use only a free path; document it
    - _Requirements: 28.2, 28.3, 28.4_
    - **Check:** `npm run test -- ai-concepts` covers the credential-absent and failure paths returning static suggestions

  - [ ]* 12.2 Add the concept builder UI to the Creator
    - Optional panel that fills editable fields; the Creator flow and all e2e tests pass unchanged without any AI credential
    - _Requirements: 28.2, 28.3_
    - **Check:** `npx playwright test` still passes with no AI variables set

- [x] 13. Final checkpoint and handoff
  - Run `npm run verify && npm run build && npx playwright test && npm run check:kiro && npm run check:docs`
  - Confirm the work followed the brief's delivery order: slice (task 1), editor/media/audio (3), email/expiry/cleanup/demo/polish (5), verification (7 to 8), Kiro artifacts and docs (9 to 11)
  - _Requirements: 28.1_
  - Confirm `docs/TEST_REPORT.md` matches the runs, then write the handoff: exact local run command, verified URLs, files to read first, e2e checks that passed, and the external setup that remains (deployment, real email, public repo, YouTube, Devpost submission; all need team authorization)
  - Ensure all tests pass, ask the user if questions arise.

- [x] 14. Cinematic backdrop on `/`, `/create`, `/demo` (Requirement 29)
  - [x] 14.1 Update the spec
    - Requirement 29, the "Cinematic Backdrop" design section, and this task
    - _Requirements: 29.1 to 29.14_
    - **Check:** `npm run check:kiro && npm run check:docs` exit 0
  - [x] 14.2 Process the video and produce stills
    - `scripts/process-backdrop.ts`, `npm run backdrop:generate`, `public/backdrop/`, `BACKDROP` constants in `lib/config.ts`, attribution entry
    - _Requirements: 29.12, 29.14_
    - **Check:** the script prints duration, size, LUFS, true peak and flashes per second within the limits; `npm run check:docs` passes
  - [x] 14.3 Backdrop state machine and provider
    - `components/backdrop/backdrop-machine.ts`, `BackdropProvider`, `Backdrop`, mounted in `app/layout.tsx`; held frame on `/create` and `/demo`, none on `/c/[token]`
    - _Requirements: 29.3, 29.4, 29.10, 29.13_
    - **Check:** `npm run test -- backdrop-machine`
  - [x] 14.4 Landing intro and reveal
    - `LandingStage`, Explore gate, play to 2.15 s, reveal content, mute control, reduced motion
    - _Requirements: 29.1, 29.2, 29.10, 29.11_
    - **Check:** `npx playwright test e2e/backdrop.spec.ts`
  - [x] 14.5 Publish outro
    - Outro after a successful publish, Skip, error and timeout fallbacks, reset to the held frame
    - _Requirements: 29.5, 29.6, 29.7, 29.8, 29.9_
    - **Check:** `npx playwright test e2e/backdrop.spec.ts e2e/duration.spec.ts`
  - [x] 14.6 Eerie styling
    - `globals.css`, `TopBar`, `decor.tsx`: scrim, vignette, grain, fog, logo glow, reduced-motion fallbacks
    - _Requirements: 29.11, 29.13, 22.1, 22.2, 22.6_
    - **Check:** `npx playwright test e2e/a11y.spec.ts`
  - [x] 14.7 Keep the suite green and add backdrop e2e
    - The `publish()` helper clicks Skip on the outro, plus `e2e/backdrop.spec.ts`
    - _Requirements: 29.1 to 29.11, 27.2_
    - **Check:** `npx playwright test` passes on all four projects
  - [x] 14.8 Documentation and final verification
    - README, JUDGE_GUIDE, TEST_REPORT, KIRO_USAGE, ATTRIBUTIONS
    - _Requirements: 29.14, 26.3_
    - **Check:** `npm run verify && npm run build && npx playwright test`

- [ ] 15. Wish and Dread moods (Requirements 30 to 34)
  - [ ] 15.1 Remove the backdrop and the recipient mood picker
    - Delete the backdrop provider, outro and `public/backdrop/`; remove `MoodPicker` and the `choose` scene from the Player; keep `mood-machine.ts`
    - Update e2e specs and the `publish()` helper that clicked the outro Skip
    - _Requirements: 29 (retired), 32.2_
    - **Check:** `npm run verify && npx playwright test` pass with no backdrop or picker references
  - [ ] 15.2 Add Mood to the data model and publish rules
    - `cards.mood` column and migration; `POST /api/cards` validates Slots and Template IDs per Mood; Wish Timed_Duration is the greeting only; Dread adds `MOOD.unmaskMs`
    - _Requirements: 31.5, 31.6, 32.5_
    - **Check:** `npm run test -- publish-limits` covers a Wish card with a scare Slot, a Dread card without one, a cross-mood Template ID, and both duration formulas
  - [ ] 15.3 Template catalog: four Templates per Mood
    - Manifest version 2 with `mood`, `license`, `sourceUrl`; `templatesFor(mood)`; download or generate the eight clip sets, re-encode, measure; mood rules in `scripts/check-templates.ts`
    - _Requirements: 34.1 to 34.5, 24.3, 24.6_
    - **Check:** `npm run check:templates` exits 0; a Vitest case fails a Wish entry with a scare clip and a Dread pair over 30 s
  - [ ] 15.4 Mood look: theme variables, fonts, icons
    - `MoodProvider`, CSS variables per Mood, self-hosted Playfair Display, Dancing Script, Nosifer, Creepster; `MoodIcon` with the team's Icon_Pair SVGs
    - _Requirements: 31.2, 31.4, 3.10, 22.6_
    - **Check:** `npx playwright test e2e/mood.spec.ts`; `npm run check:docs` finds an attribution for every font and icon file
  - [ ] 15.5 Landing page with the Spider_Lure and the Unmasking
    - Wish_Look landing, hint text, `SpiderLure` (drag, spring back, threshold, button activation), `Unmasking`, Unmask_Sound (always on, started by the gesture), reduced-motion crossfade; the page stays on `/` and the "Create a card" button turns into "Plan the scare", which opens `/create?mood=dread`
    - _Requirements: 30.1 to 30.12_
    - **Check:** `npx playwright test e2e/home.spec.ts` covers a short pull springing back, a full mouse pull, a touch pull, Enter on the spider, the "Create a card" path, reduced motion and the 3 s bound
  - [ ] 15.6 Creator in each Mood
    - Wish: one Slot, Wish Templates and presets, no Jumpscare preview. Dread: current Creator in the Dread_Look. Mood-voiced default text
    - _Requirements: 31.1 to 31.4, 31.7_
    - **Check:** `npm run test -- creator-form` covers both Moods; `npx playwright test e2e/combos.spec.ts` publishes a Wish card with a Template and with an Upload
  - [ ] 15.7 Recipient flow and final card per Mood
    - Shared Envelope; Wish `greeting → final`; Dread with the Unmasking as the transition; onward action per Mood
    - _Requirements: 32.1, 32.3, 32.4, 32.6 to 32.9_
    - **Check:** `npm run test -- player-machine` covers the Wish path; `npx playwright test e2e/anniversary.spec.ts e2e/controls.spec.ts` covers both Moods and asserts the sealed screen HTML is identical
  - [ ] 15.8 Link preview image
    - `opengraph-image.tsx` for `/c/[token]`; generic image for unknown, malformed and expired tokens
    - _Requirements: 33.1 to 33.4_
    - **Check:** `npm run test -- recipient-route` asserts a 1200 × 630 PNG, equal bytes for the three invalid cases, and an unchanged card row
  - [ ] 15.9 Docs and full verification
    - Steering `product.md` and `structure.md`, README, JUDGE_GUIDE, DEMO_SCRIPT (spider pull in the first 15 s), TEST_REPORT, ATTRIBUTIONS, DEVPOST costume angle
    - _Requirements: 26.1, 26.3, 26.5, 34.4_
    - **Check:** `npm run verify && npm run build && npx playwright test && npm run check:docs`
  - [ ] 15.10 Dread Creator decoration: typing creatures
    - [x] `TypingCritters`: one creature per letter, falling from just below it
    - [x] A ghost that carried the panel was built and then removed (team decision 2026-12-02), with the old step effects and the Dread header sticker
    - _Requirements: 31.8 to 31.10, 22.1_
    - **Check:** `npm run verify`; `npx playwright test e2e/a11y.spec.ts`

- [ ] 16. Occasion themes, animated cards and the card fly-in (Requirements 35 to 40)
  - [x] 16.1 Spec and product rules
    - Requirements 35 to 40, this task, the design section; update `.kiro/steering/product.md` for sound on at Open Letter and stylized blood
    - _Requirements: 35 to 40_
    - **Check:** `npm run check:kiro && npm run check:docs`
  - [x] 16.2 Occasions and the manifest
    - New occasion IDs, default text per occasion and Mood, manifest version 3 with `kind`, `templateFor(occasion, mood)`, manifest check rules, clear old cards
    - _Requirements: 35.1 to 35.6, 24.3_
    - **Check:** `npm run test -- creator-form publish-limits && npm run check:templates`
  - [x] 16.3 Player scenes and sound on at Open Letter
    - New scenes in `player-machine.ts`, sound on with the tap, mute always visible
    - _Requirements: 36.3, 36.5, 37.1, 38.3, 38.4, 39.1_
    - **Check:** `npm run test -- player-machine`
  - [ ] 16.4 Theme envelopes and the Envelope_Hint
    - _Requirements: 38.1, 38.2_
    - **Check:** `npm run test -- player-ui` asserts identical envelope markup for the Wish and Dread Templates of one occasion and twist-free text
  - [ ] 16.5 Christmas Animated_Card, Wish and Dread (Burn_Transform, Card_Jumpscare, dark letter)
    - _Requirements: 36.1 to 36.7, 39.2 to 39.4_
    - **Check:** frame captures of each phase reviewed by the team; `npx playwright test e2e/cards.spec.ts`
  - [ ] 16.6 Halloween: cute Wish Animated_Card and dark Dread Animated_Card (carved jack-o'-lantern and dark letter)
    - Changed 2026-12-01: the Halloween Dread Template is an Animated_Card, not a video pair (35.4). The Card_Fly_In is covered by the Congrats video Templates. The Dread card art is built in task 17.8
    - _Requirements: 35.4, 36.1 to 36.7, 39.3_
    - **Check:** `npm run check:templates`; `npx playwright test e2e/cards.spec.ts`
  - [ ] 16.7 Anniversary, Birthday and Congrats video pairs
    - Retired 2026-12-01: Anniversary and Birthday removed (Requirement 35). The Congrats pair stays in scope under task 17.6 and 17.9
    - _Requirements: 35.2, 37.3, 37.4_
    - **Check:** `npm run check:templates`; team review of the clips
  - [ ] 16.8 Landing: three banners and chips
    - Christmas as one wide banner, then Halloween and Congrats; chips for the three occasions and Something else (changed 2026-12-01, was five banners). Built in task 17.12
    - _Requirements: 40.1, 40.3, 40.4_
    - **Check:** `.local-shots/shoot-home.mjs` at 1280 and 390 with no overflow; `npx playwright test e2e/landing.spec.ts`
  - [ ] 16.9 Sound effects, attributions and full verification
    - _Requirements: 39.2, 24.6, 26.3_
    - **Check:** `npm run verify && npm run build && npx playwright test && npm run check:docs`

- [ ] 17. Rituals, ghost text, haunted creator and the judges' letter (Requirements 41 to 44)
  - [x] 17.1 Spec and steering
    - Requirements 41 to 44 and the changes to 1.2, 18.2, 26.5, 27.3, 32.3, 32.4, 35, 36 and 40; the "Rituals" design section; this task; steering `product.md`, `structure.md` and `player.md`; both skills
    - _Requirements: 41 to 44, 25.2, 25.3, 25.4, 25.5_
    - **Check:** `npm run check:kiro && npm run check:docs`
  - [ ] 17.2 Remove Anniversary and Birthday
    - Occasion IDs, default text, manifest entries and clips, landing banners and chips, tests; clear old local cards
    - _Requirements: 35.1, 35.2, 40.1, 40.2, 40.4_
    - **Check:** `npm run verify`
  - [ ] 17.3 Ritual contract and state machine
    - `RITUAL` in `lib/config.ts`; `lib/rituals.ts` (`ritualFor`, `ritualAddedMs`); the `ritual` scene, `LETTER_ENDED`, `RITUAL_DONE` and `cardFrom: "afterRitual"` in `player-machine.ts`; the ritual shell and stubs in `components/player/rituals/`
    - _Requirements: 41.1 to 41.5, 41.12, 41.15_
    - **Check:** `npx vitest run tests/player-machine.test.ts`
  - [ ] 17.4 Ghost_Text function
    - `ghostTwin(text, theme, recipientName)` in `lib/cards/ghost.ts`: deterministic, keeps the recipient name, never empty, within the opening text limit
    - _Requirements: 42.1 to 42.4, 42.8_
    - **Check:** `npx vitest run tests/ghost.test.ts`
  - [ ] 17.5 Ritual sound effects
    - `tear`, `knock`, `creak`, `pop`, `chime` and `fizzle` from `scripts/generate-sfx.ts`, each under 3 s and within the Peak_Cap and the Short_Term_Limit; attribution entries
    - _Requirements: 41.16, 39.2, 24.6_
    - **Check:** `npm run sfx:generate`
  - [ ] 17.6 Player integration, shared duration helper, Halloween Dread card
    - The Ritual inside the Player stage; the scare started inside the second gesture; the Dread card order Card_Jumpscare, bleed, burn, dark letter with the Ghost_Text; `lib/cards/duration.ts` used by the server, the Creator meter and the manifest check; card letters at 6 s; `halloween-dread` as `kind: "card"`
    - _Requirements: 35.4, 36.2 to 36.5, 41.1, 41.6, 41.12 to 41.18, 42.6, 42.7_
    - **Check:** `npm run test -- cards templates player-machine && npm run check:templates`
  - [ ] 17.7 Unwrap ritual (Christmas)
    - Tear the paper by drag, or click, tap, Enter or Space; golden-light Reward; lid-on-darkness Fake_Out and "Look inside"
    - _Requirements: 41.2 to 41.11, 41.13, 41.16_
    - **Check:** `npx playwright test e2e/rituals.spec.ts`
  - [ ] 17.8 Knock ritual and Halloween Dread art
    - Three knocks; "Trick or treat!" ghost Reward; empty-hallway Fake_Out and "Close the door"; the carved jack-o'-lantern Card_Jumpscare and the dark Halloween letter
    - _Requirements: 35.4, 36.3, 39.3, 41.2 to 41.11, 41.13, 41.16_
    - **Check:** `npx playwright test e2e/rituals.spec.ts`
  - [ ] 17.9 Popper ritual (Congrats)
    - Pull the string by drag, or click, tap, Enter or Space; confetti Reward; fizzle Fake_Out and "Pull it again"
    - _Requirements: 41.2 to 41.11, 41.13, 41.16_
    - **Check:** `npx playwright test e2e/rituals.spec.ts`
  - [ ] 17.10 E2E for rituals and updated scenarios
    - `e2e/rituals.spec.ts`: identical first ritual screen in both Moods, a short drag springs back, keyboard path, hint, Skip and Mute during the Ritual, reduced motion. `e2e/story.spec.ts` replaces `e2e/anniversary.spec.ts` and uses the Congrats Dread video Template. Other specs step through the Ritual
    - _Requirements: 27.2, 27.3, 41.3, 41.8 to 41.13, 41.15_
    - **Check:** `npx playwright test`
  - [ ] 17.11 Haunted Dread Creator and Ghost_Text in the Creator
    - Hold_To_Seal with click and keyboard alternatives, spider cursor, ink bleed, cracked-phone frame, Dread-voice errors, the Ghost_Text under the opening text; the Wish Creator unchanged
    - _Requirements: 22.1 to 22.5, 42.5, 43.1 to 43.12_
    - **Check:** `npx playwright test e2e/haunted-creator.spec.ts`
  - [ ] 17.12 Landing with three occasions
    - Christmas as one wide banner, then Halloween and Congrats; chips for the three occasions and Something else
    - _Requirements: 22.1, 40.1, 40.3, 40.4_
    - **Check:** `npx playwright test e2e/landing.spec.ts e2e/a11y.spec.ts`
  - [ ] 17.13 Judges' letter
    - `/demo` plays the Christmas Dread card addressed "For the Kiroween judges" from "the Wish & Dread team", opening "Merry Kiroween, judges!", with a sincere thank-you and the Ritual; no Card row; ignores expiry; `DEMO_ENABLED`
    - _Requirements: 18.2 to 18.6, 44.1 to 44.6_
    - **Check:** `npm run test -- demo`
  - [ ] 17.14 Docs and the Kiro story
    - README, JUDGE_GUIDE, DEMO_SCRIPT (one Christmas story), TEST_REPORT, KIRO_USAGE (spec, steering, skills, agent, hooks and the parallel agent waves), ATTRIBUTIONS, DEVPOST
    - _Requirements: 25.8, 25.9, 26.1, 26.3, 26.5_
    - **Check:** `npm run check:docs`
  - [ ] 17.15 Final verification and QA agent review
    - Full suite, build and release check, then a read-only review by the `qa-release-reviewer` agent against Requirements 41 to 44
    - _Requirements: 25.6, 27.1, 27.2_
    - **Check:** `npm run verify && npm run build && npx playwright test && npm run check:release`

- [ ] 18. Spirit board and Hand_Scare (Requirements 45 to 48)
  - [x] 18.1 Spec, steering and server data
    - Requirements 45 to 48 and the changed-criteria table; the "Spirit board and Hand_Scare" design section; this task; steering `product.md`. `cards.spirit_word` and `cards.spirit_clue` (migration `0003_card_spirit`), the `SPIRIT` block in `lib/config.ts`, `normalizeSpiritWord` and `spiritDefaults` in `lib/cards/spirit.ts`, publish validation, `PlayableCard.spirit`, cleanup, demo and sample cards
    - _Requirements: 45.1 to 45.7, 45.11, 45.12, 25.2, 25.4_
    - **Check:** `npx vitest run tests/spirit.test.ts tests/cleanup.test.ts && npm run check:kiro && npm run check:docs`
  - [ ] 18.2 Spirit board component
    - `components/player/spirit/SpiritBoard.tsx`: board, clue, possessed planchette, dwell, tap and typed selection, whispers and candles, `onResult` once; dev page `/dev/spirit`
    - _Requirements: 45.8 to 45.10, 22.3, 48.5_
    - **Check:** team review of `/dev/spirit` screenshots at 390 and 1280 px
  - [ ] 18.3 Hand_Scare 3D component
    - `components/player/hand/HandScare.tsx`, `preloadHand()`, the rigged hand model and textures with a redistributable license, the 2D fallback; dev page `/dev/hand`
    - _Requirements: 46.1, 46.4 to 46.6, 48.1, 48.5_
    - **Check:** team review of `/dev/hand` screenshots; the 2D fallback with WebGL disabled
  - [ ] 18.4 Impact overlay and sounds
    - `components/player/scare/ImpactOverlay.tsx` (crack, handprint, shake, blackout, blood text, buttons); sounds `whisper`, `heartbeat`, `scrape`, `candleout`, `crawl`, `slam`, `scream` within the audio limits; dev page `/dev/scare`
    - _Requirements: 46.2, 46.3, 47.4, 47.5, 48.3, 48.4_
    - **Check:** `npm run sfx:generate` prints every sound within the Peak_Cap and the Short_Term_Limit
  - [ ] 18.5 Player integration and state machine
    - Dread scenes in `player-machine.ts`: refusal, board, `wrong` and `tooEasy` outcomes, the silence, the Hand_Scare, the after-scare buttons, Try again with a faster scare; Wish unchanged
    - _Requirements: 47.1 to 47.8, 48.2_
    - **Check:** `npm run test -- player-machine`
  - [ ] 18.6 Dread Creator fields
    - Secret word and clue fields with the English errors, the clips step hidden in Dread, the default rule shown as a hint
    - _Requirements: 45.1 to 45.6, 47.6_
    - **Check:** `npm run test -- creator-form`
  - [ ] 18.7 Judge demo with the spirit board
    - `/demo` spells "KIRO" on the board, then the Hand_Scare and the judges' letter
    - _Requirements: 45.12, 44.1 to 44.6_
    - **Check:** `npm run test -- demo`
  - [ ] 18.8 E2E for the Dread flow
    - Both outcomes, keyboard and tap selection, Try again, Read the letter, reduced motion, the Envelope identical to Wish, Wish flow unchanged
    - _Requirements: 27.2, 47.1 to 47.8, 48.5, 48.6_
    - **Check:** `npx playwright test`
  - [ ] 18.9 Docs, attributions and final verification
    - README, JUDGE_GUIDE, DEMO_SCRIPT, TEST_REPORT, ATTRIBUTIONS (hand, spirit board, scare sounds), DEVPOST
    - _Requirements: 24.6, 26.1, 26.3, 48.3, 48.4_
    - **Check:** `npm run verify && npm run build && npx playwright test && npm run check:docs`

- [ ] 19. Gift box and card (Requirements 49 to 51; superseded by task 20 on 2026-12-03)
  - [x] 19.1 Spec and config
    - Requirements 49 to 51 and the changed-criteria table; the "Gift box" design section; this task; steering `product.md`; `SPIRIT.lives` and the `BOX` block in `lib/config.ts`; the START HERE section of `docs/HANDOFF.md`
    - _Requirements: 49 to 51, 25.2, 25.3, 25.4_
    - **Check:** `npx tsc --noEmit && npx vitest run && npm run check:kiro && npm run check:docs`
  - [ ] 19.2 Gift boxes and sounds
    - `components/player/box/GiftBox.tsx`: one box per occasion with the card on top, identical markup in both Moods while closed, stages `closed`, `opening`, `open`, `locked`, `board`, `burst`, Miss reactions driven by `misses`, reduced motion; sounds `scratch`, `thud`, `rattle`, `lockclick`, `lidlift`, `paperpeel` within the audio limits; dev page `/dev/box`; attributions
    - _Requirements: 49.1 to 49.6, 49.9, 50.1 to 50.3, 50.7, 50.8, 51.1, 51.2, 51.6 to 51.8, 51.14, 51.15, 24.6_
    - **Check:** `npm run sfx:generate` prints every sound within the Peak_Cap and the Short_Term_Limit; team review of `/dev/box` screenshots at 390 and 1280 px
  - [ ] 19.3 Spirit board in the lid with lives
    - SpiritBoard `variant="lid"` (no own table, candles or background), `lives`, `onMiss`, `data-misses`; a wrong letter is rejected and keeps the spelled letters; `onResult("wrong")` on the last Miss; every existing testid kept
    - _Requirements: 51.3 to 51.5, 51.8, 51.11, 22.3_
    - **Check:** `npx tsc --noEmit`; team review of `/dev/spirit` with the lid variant
  - [ ] 19.4 Player integration and background
    - Box scenes and `misses` in `player-machine.ts`; the Gift_Box replaces the sealed letter; Wish opens into the surprise and the Final_Card with no Ritual; Dread runs the locked lid, the Lid_Board, the three Misses, the Hand_Scare from the box, Try again resetting the Misses; `--box-light` on the Player root from `BOX`; Skip and Mute visible except during the Hand_Scare; the live region; the judges' letter in the Christmas box
    - _Requirements: 49.5, 49.7, 49.8, 50.2, 50.4 to 50.6, 51.4, 51.8 to 51.13, 51.16, 44.3_
    - **Check:** `npm run test -- player-machine`
  - [ ] 19.5 E2E for the gift box
    - The closed box identical in both Moods, Wish opening to the Final_Card, Dread three Misses to the Hand_Scare, a right word to `tooEasy`, Try again resets the Misses, keyboard path, reduced motion, no horizontal scroll at 360 px; update specs that used `open-letter` and the rituals
    - _Requirements: 27.2, 27.3, 49.3, 49.6, 49.9, 50.4, 51.4 to 51.11, 51.15_
    - **Check:** `npx playwright test`
  - [ ] 19.6 UI review and polish
    - Run the `ui-costume-reviewer` agent on the box in both Moods and every occasion, and fix its findings in one wave
    - _Requirements: 49.3, 49.5, 51.6 to 51.8, 22.1_
    - **Check:** reviewer findings recorded and the fixes reviewed in screenshots
  - [ ] 19.7 Docs
    - README, JUDGE_GUIDE, DEMO_SCRIPT, TEST_REPORT, KIRO_USAGE, DEVPOST and ATTRIBUTIONS describe the gift box; steering `structure.md` and `player.md` name the box folder
    - _Requirements: 24.6, 25.4, 26.1, 26.3, 26.5_
    - **Check:** `npm run check:docs && npm run check:kiro`

- [ ] 20. Wooden box and the lying demon (Requirements 52 to 54)
  - [x] 20.1 Spec and steering
    - Requirements 52 to 54 and the changed-criteria table; the "Wooden box and the lying demon" design section; this task; steering `product.md`; the START HERE section of `docs/HANDOFF.md`
    - _Requirements: 52 to 54, 25.2, 25.3, 25.4_
    - **Check:** `npm run check:kiro && npm run check:docs`
  - [x] 20.2 3D wooden boxes and the candlelit table
    - `components/player/box3d/WoodBox.tsx` (`WoodBox`, `preloadWoodBox`), `Table.tsx` (`Table`, `candleSpots`); one box per occasion with PBR wood, metal fittings and lining; candles as key lights with soft shadows; stages `closed`, `opening`, `open`, `locked`, `lettered`, `burst`; a photo-based 2D fallback; reduced motion; `scripts/prepare-box-assets.ts`, `public/textures/box/`, dev page `/dev/box3d`, `docs/attributions/box3d.md` (built in wave 1, commit `9b0cc97`)
    - _Requirements: 52.1 to 52.10, 52.12, 52.13, 53.1 to 53.3, 54.1, 24.6_
    - **Check:** `npx tsc --noEmit`; team review of `/dev/box3d` screenshots at 390 and 1280 px
  - [x] 20.3 Key modal
    - `components/player/key/KeyModal.tsx`: states `locked` and `unlocked`, a blurred disabled input when locked, "Summon the demon" and "Open the box", focus trap and focus return, letters only, uppercase, max N, submit only with N letters; portal at z-index 950; dev page `/dev/key` (built in wave 1, commit `9b0cc97`)
    - _Requirements: 54.2, 54.3, 54.10, 54.11, 22.2, 22.4_
    - **Check:** `npx tsc --noEmit`; team review of `/dev/key` in both states
  - [x] 20.4 Lying demon on the spirit board
    - SpiritBoard props `demonWord`, `entry="after-demon"`, `onEntered(value)`; `data-phase` `demon` then `entry`; the planchette spells the word reversed (700 ms + 900 ms per letter + 800 ms); the two blood-ink hints; the strip locked during the demon; every existing testid kept (built in wave 1, commit `9b0cc97`)
    - _Requirements: 54.5 to 54.9, 54.19, 54.21, 22.3_
    - **Check:** `npx tsc --noEmit`; team review of `/dev/spirit` with `entry="after-demon"`
  - [ ] 20.5 Player integration
    - Scenes `box`, `opening`, `locked`, `keyLocked`, `board`, `keyOpen`, `lettered` and the wrong path in `player-machine.ts`; the Table and WoodBox replace the GiftBox; Wish opens to the Final_Card; Dread gloom, Key_Modal, demon board, right and wrong outcomes; ImpactOverlay hides "Read the letter" after kind `wrong`; no Skip in Dread, Mute kept; Creator previews; the judges' letter with "KIRO"
    - _Requirements: 52.3, 52.8, 52.11, 53.4 to 53.6, 54.1, 54.4, 54.9, 54.12 to 54.18, 54.22, 54.23_
    - **Check:** `npm run test -- player-machine`
  - [ ] 20.6 E2E for the wooden box
    - The closed box identical in both Moods; Wish opening to the Final_Card; Dread locked box, Key_Modal locked, summon, demon spelling reversed, entering the reversed word scares with only "Try again", entering the word unlocks the modal, a wrong key scares, the right key to `tooEasy` and the Final_Card; no Skip in Dread; keyboard path; reduced motion; no horizontal scroll at 360 px; update specs that used the gift box
    - _Requirements: 27.2, 27.3, 52.3, 52.7, 52.12, 53.4, 54.2 to 54.18, 54.21_
    - **Check:** `npx playwright test`
  - [ ] 20.7 UI review and polish
    - Run the `ui-costume-reviewer` agent on the wooden box, the Key_Modal and the demon board in both Moods and every occasion, and fix its findings in one wave
    - _Requirements: 52.4, 52.5, 52.6, 54.5, 54.6, 22.1_
    - **Check:** reviewer findings recorded and the fixes reviewed in screenshots
  - [ ] 20.8 Docs
    - README, JUDGE_GUIDE (`/demo`: the demon spells ORIK, enter KIRO), DEMO_SCRIPT, TEST_REPORT, KIRO_USAGE, DEVPOST and ATTRIBUTIONS (merge `docs/attributions/box3d.md`) describe the wooden box and the lying demon; steering `structure.md` and `player.md` name `box3d/` and `key/`
    - _Requirements: 24.6, 25.4, 26.1, 26.3, 26.5_
    - **Check:** `npm run check:docs && npm run check:kiro`

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. The e2e tasks 7.4 to 7.12 and unit tests in 7.2 are required.
- Each task lists requirement IDs and the check that proves it. Checkpoints rerun the checks cumulatively.
- `design.md` defines Correctness Properties and states that property-based tests (fast-check via Vitest) are optional. They are kept as optional sub-tasks marked `*`, and example-based tests remain the required baseline. Add `fast-check` as a dev dependency only if an optional property task is taken.
- `npm run check:docs` is introduced in task 11.1 as a small script; add it to `package.json` there.
- Real email delivery, deployment, and public posting depend on credentials and authorization. Docs must mark them unverified until done.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "1.5"] },
    { "id": 2, "tasks": ["1.6", "1.7"] },
    { "id": 3, "tasks": ["1.8"] },
    { "id": 4, "tasks": ["1.9"] },
    { "id": 5, "tasks": ["2"] },
    { "id": 6, "tasks": ["3.1", "3.2", "3.6", "3.8"] },
    { "id": 7, "tasks": ["3.3", "3.7", "3.9"] },
    { "id": 8, "tasks": ["3.4", "3.10", "3.12"] },
    { "id": 9, "tasks": ["3.5", "3.11"] },
    { "id": 10, "tasks": ["3.13", "3.14", "3.15"] },
    { "id": 11, "tasks": ["4"] },
    { "id": 12, "tasks": ["5.1", "5.3", "5.5"] },
    { "id": 13, "tasks": ["5.2", "5.4", "5.6"] },
    { "id": 14, "tasks": ["5.7", "5.8", "5.9"] },
    { "id": 15, "tasks": ["6"] },
    { "id": 16, "tasks": ["7.1", "7.3"] },
    { "id": 17, "tasks": ["7.2", "7.4", "7.5", "7.6", "7.7", "7.8", "7.9", "7.10", "7.11", "7.12"] },
    { "id": 18, "tasks": ["8"] },
    { "id": 19, "tasks": ["9.1", "9.2", "9.3", "9.4", "9.5"] },
    { "id": 20, "tasks": ["9.6"] },
    { "id": 21, "tasks": ["10"] },
    { "id": 22, "tasks": ["11.1", "11.2", "11.4", "11.7"] },
    { "id": 23, "tasks": ["11.3", "11.5", "11.6", "11.8"] },
    { "id": 24, "tasks": ["12.1"] },
    { "id": 25, "tasks": ["12.2"] },
    { "id": 26, "tasks": ["13"] }
  ]
}
```

## Implementation notes (deviations from the plan, recorded during the build)

- Bundled clips live in `public/templates/` (served as static files), not `templates/clips/`. The manifest stays at `templates/manifest.json`.
- Processing runs inside `POST /api/uploads/complete` (Node runtime, `maxDuration = 300`) instead of a separate `/api/media/process` route. `scripts/process-media.ts` runs the same `processClip`.
- Every processed clip is MP4 H.264 + AAC. WebM (VP9/AV1 + Opus) uploads are re-encoded once, because WebKit could not play WebM in the e2e run.
- Audio limits: true peak −1.5 dBTP and short-term −14 LUFS for every clip, plus a momentary −10 LUFS cap on the jumpscare to catch brief spikes. The pair rule is applied in the shared player by a Web Audio gain. If Web Audio is unavailable, the jumpscare is muted.
- The judge demo serves template media from `/templates/...`, so there is no `/api/demo/media` route. 7.11: the demo's independence from expiry is in `e2e/expiry.spec.ts`. The `DEMO_ENABLED=false` switch is covered by `tests/demo.test.ts` and a production-mode check recorded in `docs/TEST_REPORT.md`.
- Media-failure e2e (7.8) deletes the processed upload on disk instead of intercepting requests, because Playwright cannot intercept WebKit media requests.
- 9.6: `check:kiro` is exercised by every `npm run verify` run. The planned "temp copy" Vitest test was not written.
- Optional property tasks (marked `*`) were not taken. Example-based tests cover token uniqueness (2,000 tokens), equal 404s, random clamp moves (500 cases) and the sealed start state.
- Task 17 ran in parallel agent waves coordinated by a lead agent. Each wave gave every file exactly one owner agent, and the shared product decisions lived in one contract file that every agent read first. Only the lead agent commits.
