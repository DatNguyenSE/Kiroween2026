---
inclusion: always
---

# Tech stack

| Layer | Choice |
|---|---|
| App | Next.js 16 App Router, React 19, TypeScript strict |
| Database | Drizzle ORM. Supabase Postgres via the Supavisor transaction pooler (`prepare: false`) when `DATABASE_URL` is set, otherwise file-backed PGlite in `.local-db/` |
| Storage | `lib/storage/adapter.ts`. Supabase Storage private bucket when `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set, otherwise `.local-storage/` |
| Media | `ffmpeg-static` + `ffprobe-static`, spawned without a shell. Output is always MP4 (H.264 + AAC) |
| Email | `lib/email/adapter.ts`. Brevo API when `BREVO_API_KEY` is set, otherwise the labeled mock mailbox at `/dev/mailbox` |
| Hosting | Vercel Hobby, daily cron `/api/cron/cleanup` (see `vercel.json`) |
| Tests | Vitest (`tests/`), Playwright on Chromium and WebKit at 390×844 and 1280×800 (`e2e/`) |

## Commands

- `npm run dev`: local app on http://localhost:3000 with zero credentials.
- `npm run verify`: lint, typecheck, unit tests, template check, Kiro artifact check.
- `npm run e2e`: Playwright suite (starts its own dev server on port 3100).
- `npm run check:templates`, `npm run check:loud`, `npm run check:kiro`, `npm run check:release`.
- After changing `db/schema.ts`: `npm run db:generate`, commit `drizzle/`, then `npm run migrate` against Supabase.

## Conventions

- Limits and thresholds live only in `lib/config.ts`.
- Time comes only from `lib/clock.ts` (`now()`), never `new Date()` in expiry or cleanup logic.
- Server-only modules import `server-only`. Secrets are never `NEXT_PUBLIC_`.
- Never log names, email addresses or message text. Hash with `saltedHash`.
- Route handlers wrap work in `handle()` from `lib/http.ts` and throw `AppError` with an English message that names the cause and the next step.
