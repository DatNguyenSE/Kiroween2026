# Deployment

Target: **Vercel Hobby + Supabase Free + Brevo Free**, no paid dependencies for hackathon traffic. Local development needs no accounts at all.

```mermaid
flowchart LR
  B[Browser] -->|pages, API| V[Vercel: Next.js functions]
  B -->|PUT clip, signed URL| SS[(Supabase Storage, private bucket)]
  B -->|GET clip, 10-min signed URL| SS
  V -->|Drizzle, pooler :6543| DB[(Supabase Postgres)]
  V -->|signed URLs, processed files| SS
  V -->|ffmpeg-static / ffprobe-static| V
  V -->|POST /v3/smtp/email| BR[Brevo]
  C[Vercel Cron, daily] -->|GET /api/cron/cleanup + Bearer| V
```

## Why this stack

| Need | Choice | Why |
|---|---|---|
| Web app + API | Next.js 16 on Vercel Hobby | Free, one repo for UI and API, functions run up to 300 s |
| Uploads larger than 4.5 MB | Browser uploads straight to a Supabase signed URL | Vercel function bodies are capped at 4.5 MB on Hobby |
| Database | Supabase Postgres + Drizzle migrations | Free 500 MB. Same vendor as storage. Plain SQL migrations |
| Media checks and loudness | `ffmpeg-static` in the upload-complete function | Binaries fit the 250 MB bundle. A 25 MB / 30 s clip finishes in seconds |
| Rate limits, idempotency | Postgres tables | No extra service |
| Email | Brevo transactional API behind an adapter | Free 300/day. The mock adapter works with no account |
| Cleanup | Vercel Cron once a day | The Hobby cron limit is daily. Expiry is checked on every request anyway |

Alternatives that were considered and rejected: Vercel Blob (adds a second vendor), Cloudflare R2 (needs a card on file), Neon (replaced by Supabase at the team's request).

## Verified service limits

Checked on 2026-11-27 against the official pages. Re-check before deploying.

| Service | Limit that matters | Source |
|---|---|---|
| Vercel Hobby functions | 4.5 MB request body, 300 s max duration, 2 GB memory, 250 MB uncompressed bundle | [Functions limits](https://vercel.com/docs/functions/limitations) |
| Vercel Hobby bandwidth | 100 GB/month Fast Data Transfer | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| Vercel Cron (Hobby) | Once per day, ±59 min precision | [Cron usage and pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing) |
| Supabase Free database | 500 MB per project, 2 active free projects, **pauses after 1 week without activity** | [Pricing](https://supabase.com/pricing), [FAQ](https://supabase.com/kb/faqs/platform/database-only-cost) |
| Supabase Free storage | 1 GB total, **50 MB max per object**, 5 GB egress/month shared with the DB | [Pricing](https://supabase.com/pricing), [File limits](https://supabase.com/docs/guides/storage/uploads/file-limits) |
| Supabase connections | Transaction pooler on port 6543 for serverless (no prepared statements). Direct connection for migrations | [Connecting to Postgres](https://supabase.com/docs/guides/database/connecting-to-postgres) |
| Brevo Free | 300 emails/day. SPF + DKIM domain authentication required for Gmail/Yahoo/Microsoft. A free-mail address (gmail.com) cannot be an authenticated sender | [Free plan limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan), [Sender requirements](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders) |

How the app stays inside them (all in [`lib/config.ts`](../lib/config.ts)):

| App limit | Value | Fits because |
|---|---|---|
| Upload size | 25 MB per clip | Under Supabase's 50 MB object cap. Bypasses the 4.5 MB body cap |
| Uploads | 20 sign requests per client per hour | Bounds storage growth. Unused uploads are deleted after 24 h |
| Publish | 20 cards per client per hour | |
| Email | 5 per card per day, 10 per client per hour, 250 total per day | Under Brevo's 300/day |
| Card lifetime | 7 days, then cleanup deletes the uploads | Keeps storage under 1 GB at hackathon scale |

**Upgrade triggers:** storage near 1 GB or egress near 5 GB/month → Supabase Pro. More than 250 emails/day → Brevo paid tier. Bandwidth near 100 GB → Vercel Pro. A project that must never pause → Supabase Pro.

## Environment variables

All server-only. The list is in [`.env.example`](../.env.example). Never commit real values. `.env` and `.env.local` are ignored.

| Variable | Needed in production | Purpose |
|---|---|---|
| `APP_BASE_URL` | Yes | Base of email links, e.g. `https://wish-and-dread.vercel.app`. Email links are never built from the request Host header in production |
| `DATABASE_URL` | Yes | Supabase **Transaction pooler** string (port 6543) |
| `DIRECT_URL` | For migrations | Supabase **Direct connection** string (port 5432) |
| `SUPABASE_URL` | Yes | `https://<ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Project Settings → API → service_role. Server only, never `NEXT_PUBLIC_` |
| `SUPABASE_STORAGE_BUCKET` | No | Defaults to `card-media` |
| `BREVO_API_KEY` | No | Unset = labeled mock mailbox, no real email |
| `EMAIL_FROM`, `EMAIL_FROM_NAME` | With Brevo | A sender on a domain authenticated in Brevo |
| `CRON_SECRET` | Yes | Random 32+ characters. Vercel sends it as `Authorization: Bearer …` to the cron route |
| `HASH_SALT` | Yes | Random string used to hash client addresses and recipient emails |
| `DEMO_ENABLED` | No | Anything except `false` keeps `/demo` on |
| `CLOCK_OVERRIDE_ISO`, `E2E_TEST_HOOKS` | Never | Development and test only. Ignored when `NODE_ENV=production` |

Without `DATABASE_URL` and the Supabase keys, a production deploy on Vercel refuses to start the database or storage, instead of silently writing to the function's temporary disk.

## Local setup

Requires Node 20.9+ (tested on Node 24) and Git. FFmpeg is installed by npm.

```
git clone https://github.com/DatNguyenSE/Kiroween2026.git
cd Kiroween2026
npm install
npm run dev
```

Open http://localhost:3000. Data goes to `.local-db/` (PGlite) and `.local-storage/`. Email goes to http://localhost:3000/dev/mailbox, labeled as a local mock. To reset: stop the server and delete `.local-db` and `.local-storage`.

npm 11+ asks you to approve install scripts. `package.json` already approves `ffmpeg-static` and `esbuild` through `allowScripts`. If `ffmpeg-static` has no binary, run `npm rebuild ffmpeg-static`.

## Production setup (team action, needs your accounts)

### 1. Supabase

1. Create a Free project at https://supabase.com (one of your 2 free projects). Save the database password.
2. **Connect** dialog: copy the Transaction pooler string → `DATABASE_URL`, and the Direct connection string → `DIRECT_URL`. If your network has no IPv6, use the Session pooler string (port 5432) for `DIRECT_URL`.
3. **Storage** → New bucket `card-media`, **Private**, file size limit 50 MB or less.
4. **Project Settings → API**: copy the Project URL → `SUPABASE_URL` and the `service_role` key → `SUPABASE_SERVICE_ROLE_KEY`.
5. Apply the migrations from your machine:
   ```
   $env:DIRECT_URL="postgresql://..."   # PowerShell; use export on macOS/Linux
   npm run migrate
   ```

### 2. Brevo (optional, for real email)

1. Create a free account. **Senders, Domains & Dedicated IPs → Domains**: add a domain you own and publish the SPF and DKIM records it shows. Wait for it to verify.
2. Add a sender on that domain, e.g. `letters@yourdomain.com` → `EMAIL_FROM`.
3. **SMTP & API → API keys**: create a key → `BREVO_API_KEY`.
4. Test only with an inbox the team owns. Record the result in [`TEST_REPORT.md`](TEST_REPORT.md).

### 3. Vercel

1. Import the GitHub repo in Vercel (framework: Next.js; defaults are fine).
2. Add every production variable above for the Production environment.
3. Deploy. `vercel.json` registers the daily cron `17 3 * * *` UTC for `/api/cron/cleanup`.
4. Verify:
   ```
   curl -I https://<app>/demo
   curl -s -o NUL -w "%{http_code}" https://<app>/api/cron/cleanup     # expect 401
   curl -s -H "Authorization: Bearer <CRON_SECRET>" https://<app>/api/cron/cleanup
   ```
   Then create a card, upload a clip, publish, and open the link in a private window.

Per-client limits key on the first `X-Forwarded-For` address, which Vercel sets itself. On a host that passes the client's header through unchanged, the address can be spoofed, so put the app behind a proxy that overwrites it.

## Cleanup and retention

- Expiry is enforced on every card, media and email request: `now >= publishedAt + 7 days` returns "This surprise has expired". It does not wait for cleanup.
- The daily cron (`lib/cleanup.ts`):
  1. Runs a real query against `demo_sessions` (Supabase keep-alive).
  2. For expired cards: deletes the storage objects, then the media rows and email-send rows, then clears every content column.
  3. Deletes uploads never attached to a card after 24 h.
  4. Records a failed deletion and retries it on the next run without stopping the batch.
  5. Never touches template files. They live in the repo, not in storage.
- Retained after cleanup: card token, `publishedAt`, `expiryAt`, `status = purged`. That is only enough to show the expired page. No names, messages, emails or media are kept.
- Never stored in plain text: recipient addresses (salted SHA-256 only) and client IP addresses (salted hash only). Logs never contain names, addresses or messages.
- Run the cleanup manually: `curl -H "Authorization: Bearer $CRON_SECRET" <app>/api/cron/cleanup`.

## Supabase pause risk

Free projects pause after about a week without activity. The daily cron query lowers this risk but may not remove it ([discussion](https://github.com/orgs/supabase/discussions/53090)). **On the first morning of judging, open the Supabase dashboard and confirm the project is Active. If it is paused, select Restore.** While paused, card links fail. `/demo` still renders, because its media is static and its view counter ignores database errors.

## Judge demo switch

- `/demo` is on by default and is independent of the 7-day rule. It never creates a card.
- To turn it off: Vercel → Project → Settings → Environment Variables → set `DEMO_ENABLED=false` for Production → **Redeploy**. `/demo` then shows "The demo is closed" and the landing page hides the demo button.
- Keep it on for the whole judging period.
