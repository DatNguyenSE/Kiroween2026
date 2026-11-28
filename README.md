# Wish & Dread

**A little wish. A little terror.**

Wish & Dread turns a normal celebration into a short, personalized horror greeting. A friend gets a sealed parchment letter. It opens on a sweet greeting clip with your words on it, cuts to a quick stylized jumpscare, then lands on the sincere message you actually meant. Use it for birthdays, anniversaries, graduations, ceremonies, job offers, Halloween, or any occasion you type in. No accounts.

Built for **Kiroween 2026**, Costume Contest category.

```mermaid
flowchart LR
  A[Create: name, occasion, words] --> B[Pick clips: built-in or upload]
  B --> C[Style: drag text, font, color]
  C --> D[Preview jumpscare / full preview]
  D --> E[Seal & publish]
  E --> F[Copy Link]
  E --> G[Send by Email]
  F & G --> H[Recipient: sealed letter]
  H -->|Open Letter| I[Greeting clip + personal text]
  I -->|mood change| J[Jumpscare]
  J --> K[Final card: the real wish]
  K --> L[Prank someone else]
```

## Who it is for

People who want a greeting that gets a reaction, such as friends, partners, coworkers and families. It suits anyone who likes a harmless prank with a heartfelt ending. One template works for every occasion, all year.

## Features

- **Sealed letter**: parchment, wax seal, ink and dark red, with slow blood drips when the mood turns.
- **Two-clip editor**: built-in greeting + jumpscare pair, or upload your own for either slot (all four combinations). Combined timed playback is shown live and capped at 30 s on the server.
- **Text on video**: Auto Style or Customize (four font presets, size, color). Drag with mouse or touch, or use the arrow keys. Positions are stored relative to the visible video frame. The final card is styled separately.
- **Shared player**: preview, recipient view and judge demo use the same component. Playback starts only after Open Letter, starts muted, and has Sound On, Mute and Skip to Message. It supports reduced motion and recovers when media fails to load.
- **Safe sound**: every clip is measured (EBU R128 loudness, true peak, short-term and momentary). It is turned down to fixed caps, the jumpscare is matched to the greeting's level, and the audio is removed if it can't be verified. See [docs/TEMPLATES.md](docs/TEMPLATES.md).
- **Sharing**: Copy Link and Send by Email, both always available. The email hides the twist ("You have a surprise from Riley" or "You have a mystery letter"). Duplicate sends are blocked, and a failed send keeps the link working.
- **Privacy**: 128-bit opaque links, no names in URLs, private storage, no plain-text addresses stored. Cards expire exactly 7 days after publishing, and a daily cleanup deletes their uploads.
- **Judge demo** at `/demo`, independent of expiry, switched by `DEMO_ENABLED`.
- **Cinematic backdrop**: `/` opens on a cemetery gate with an Explore button. Explore plays the first 2.15 s of a team-recorded video (with sound), then the page content appears. That frame stays behind `/`, `/create` and `/demo`. After a successful Seal & publish the rest of the video plays and ends on its last frame, then the share section appears. Skip and a mute control are always there. Reduced motion shows the still frame with no gate, and card links (`/c/...`) never show it. See [docs/ATTRIBUTIONS.md](docs/ATTRIBUTIONS.md).

## Quick start

```
npm install
npm run dev
```

Open http://localhost:3000. No accounts or keys are needed. The database (PGlite), file storage and the mock mailbox (http://localhost:3000/dev/mailbox) are all local.

| Command | What it does |
|---|---|
| `npm run dev` | App on port 3000 |
| `npm run verify` | Lint, typecheck, unit tests, template check, Kiro artifact check |
| `npm run e2e` | Playwright on Chromium + WebKit, mobile + desktop (first run: `npx playwright install chromium webkit`) |
| `npm run backdrop:generate -- <video.mp4>` | Re-encode the backdrop video, cap its sound, check flashes, write the stills (see [docs/TEMPLATES.md](docs/TEMPLATES.md)) |
| `npm run check:loud` | Run the deliberately loud fixture through the audio pipeline |
| `npm run check:release` | Pre-judging checklist |
| `npm run build` | Production build |

## Docs

| Read this | For |
|---|---|
| [docs/JUDGE_GUIDE.md](docs/JUDGE_GUIDE.md) | A one-minute walkthrough |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Stack, verified free-tier limits, env vars, Supabase/Brevo/Vercel setup, cleanup, demo switch |
| [docs/TEMPLATES.md](docs/TEMPLATES.md) | Bundled clips, replacing them, formats, audio rules and measurements |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | What was tested, how, and what is still unverified |
| [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md) | Specs, steering, skills, agent and hooks, and what Kiro actually did |
| [docs/TEAM.md](docs/TEAM.md) | Branches and who owns what |
| [docs/DEVPOST.md](docs/DEVPOST.md), [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) | Submission draft and video shot list |
| [.kiro/specs/wish-and-dread/](.kiro/specs/wish-and-dread/) | Requirements, design and the task checklist |

## Built with

- [Kiro](https://kiro.dev): spec-driven development (requirements → design → tasks), steering, Agent Skills, a custom QA agent and hooks. See [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md).
- Next.js 16, React 19, TypeScript
- Drizzle ORM, Supabase Postgres + Storage, PGlite for local development
- FFmpeg (`ffmpeg-static`, `ffprobe-static`), EBU R128 measurement
- Brevo transactional email
- Vercel (hosting + cron)
- Vitest, Playwright, axe-core
- Fonts: Nosifer, Creepster, IM Fell English, Atkinson Hyperlegible (SIL OFL)

## License

Source code: [MIT](LICENSE). The bundled clips and sounds are original works generated by code in this repository. Fonts are SIL OFL. See [docs/ATTRIBUTIONS.md](docs/ATTRIBUTIONS.md).
