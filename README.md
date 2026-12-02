# Wish & Dread

**A little wish. A little terror.**

Wish & Dread is a card maker in costume. `/` looks like an ordinary white card maker with one spider in the corner. Pull the spider and the site unmasks into its horror look.

- A **Wish** card is a sincere greeting: an envelope, a letter or a short video with your words, a small ritual the recipient performs, a warm reward, and your message.
- A **Dread** card looks the same until the ritual. The first gesture is a fake-out, the second sets off the scare, the recipient's own words come back wrong (the Ghost_Text), and then your real message appears.

Occasions: Christmas (unwrap a gift), Halloween (knock on a door 3 times), Congrats and Something else (pull a party popper). No accounts.

Built for **Kiroween 2026**, Costume Contest category.

```mermaid
flowchart LR
  L["/ : white card maker"] -->|Create a card| CW[Wish Creator]
  L -->|pull the spider| U[Unmasking] -->|Plan the scare| CD[Haunted Dread Creator]
  CW & CD -->|Seal & publish| S[Copy Link / Send by Email]
  S --> E[Recipient: the same envelope for both moods]
  E -->|Open Letter, sound on| G[Greeting: letter or video with your words]
  G --> R[Ritual: unwrap, knock or pull]
  R -->|Wish| W[Reward] --> FW[Final card: Make your own card]
  R -->|Dread| F[Fake-out] -->|second gesture| J[Scare and Ghost_Text] --> FD[Final card: Prank someone else]
```

## Features

- **The landing costume**: a friendly card maker, a swaying spider, and an unmasking you can start by dragging, clicking or pressing Enter. Three occasion banners show each card in both moods.
- **Rituals**: Christmas unwrap, Halloween knock, Congrats popper. Identical in both moods until the first gesture. Every drag has a click and keyboard alternative.
- **Ghost_Text**: `ghostTwin` in `lib/cards/ghost.ts` builds a dark twin of the opening text by fixed rules. It appears only during Dread playback and in the Dread Creator.
- **Animated cards and video**: Christmas and Halloween are letters drawn in the browser over real photographs; in Dread they bleed, the jumpscare lunges, the paper burns black, and a dark letter shows the Ghost_Text. Congrats is a real-footage video pair that flies out of the envelope.
- **Haunted Dread Creator**: hold to seal, spider cursor, ink under the focused field, cracked-phone preview frame, spooky but clear errors.
- **Your own clips**: replace a Template with uploads (MP4 or WebM, 25 MB, 30 s timed total, checked on the server).
- **Shared player**: preview, recipient view and judge demo use the same component. Nothing plays before Open Letter; that tap turns sound on. Mute and Skip to Message are always visible. Reduced motion is supported.
- **Safe sound**: every clip is measured (EBU R128) and turned down to fixed caps, or made silent if it cannot be verified. See [docs/TEMPLATES.md](docs/TEMPLATES.md).
- **Sharing and privacy**: Copy Link and Send by Email (the email hides the twist), 128-bit opaque links, no names in URLs, cards expire exactly 7 days after publishing, daily cleanup.
- **Judge demo** at `/demo`: a Christmas Dread letter "For the Kiroween judges", independent of expiry, switched by `DEMO_ENABLED`.

## Quick start

```
npm install
npm run dev
```

Open http://localhost:3000. No accounts or keys are needed. The database (PGlite), file storage and the mock mailbox (http://localhost:3000/dev/mailbox) are all local.

| Command | What it does |
|---|---|
| `npm run dev` | App on port 3000 |
| `npm run verify` | Lint, typecheck, unit tests, template, Kiro artifact and docs checks |
| `npm run e2e` | Playwright on Chromium + WebKit, mobile + desktop (first run: `npx playwright install chromium webkit`) |
| `npm run check:templates` | Check every manifest entry against its file and the 30 s budget |
| `npm run templates:congrats` | Rebuild the Congrats clips from the footage |
| `npm run sfx:generate` | Rebuild the sound effects |
| `npm run check:loud` | Run the deliberately loud fixture through the audio pipeline |
| `npm run review:tour` | Screenshot tour for the UI review agent (needs `npm run dev`) |
| `npm run check:release` | Pre-judging checklist |
| `npm run build` | Production build |

Verified URLs: none yet. The app has not been deployed (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

## Read first

| Read this | For |
|---|---|
| [docs/JUDGE_GUIDE.md](docs/JUDGE_GUIDE.md) | A one-minute walkthrough |
| [.kiro/specs/wish-and-dread/](.kiro/specs/wish-and-dread/) | Requirements, design and the task checklist |
| [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md) | Specs, steering, skills, agents, hooks and the parallel agent waves |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | What was tested, how, and what is still unverified |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Stack, verified free-tier limits, env vars, Supabase/Brevo/Vercel setup, cleanup, demo switch |
| [docs/TEMPLATES.md](docs/TEMPLATES.md) | The six Templates, photo and clip scripts, formats, audio rules |
| [docs/ATTRIBUTIONS.md](docs/ATTRIBUTIONS.md) | Every photo, clip, sound and font with its license |
| [docs/HANDOFF.md](docs/HANDOFF.md) | Lead agent notes for the rituals sprint |
| [docs/TEAM.md](docs/TEAM.md) | Branches and who owns what |
| [docs/DEVPOST.md](docs/DEVPOST.md), [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) | Submission draft and video shot list |

## Remaining external setup

Needs the team's accounts and authorization: deploy to Vercel with Supabase, real email through Brevo, make the repo public, confirm the two Congrats Pexels video licenses in a browser, record and upload the demo video, submit on Devpost.

## Built with

- [Kiro](https://kiro.dev): spec-driven development, steering, Agent Skills, two custom review agents, hooks, and a lead agent with parallel worker agents. See [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md).
- Next.js 16, React 19, TypeScript
- Drizzle ORM, Supabase Postgres + Storage, PGlite for local development
- FFmpeg (`ffmpeg-static`, `ffprobe-static`), EBU R128 measurement, `sharp` for photo grading
- Brevo transactional email, Vercel (hosting + cron)
- Vitest, Playwright, axe-core
- Fonts: Playfair Display, Dancing Script, Nosifer, Creepster, IM Fell English, Atkinson Hyperlegible (SIL OFL)

## License

Source code: [MIT](LICENSE). Photos and footage come from Pexels and Wikimedia Commons under their licenses. Sounds are original, generated by code in this repository. Fonts are SIL OFL. See [docs/ATTRIBUTIONS.md](docs/ATTRIBUTIONS.md).
