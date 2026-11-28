# How Kiro was used

Everything below is tracked in Git under [`.kiro/`](../.kiro/). "Exercised" means it ran during the build session. "Configured" means the file exists and is valid (`npm run check:kiro`) but did not run in that session.

| Feature | Files | Status |
|---|---|---|
| Spec workflow | [`requirements.md`](../.kiro/specs/wish-and-dread/requirements.md), [`design.md`](../.kiro/specs/wish-and-dread/design.md), [`tasks.md`](../.kiro/specs/wish-and-dread/tasks.md) | **Exercised.** Kiro's spec workflow ran clarify → requirements → design → tasks → review, then the build followed `tasks.md` in its checkpoint order |
| Steering (always) | [`product.md`](../.kiro/steering/product.md), [`tech.md`](../.kiro/steering/tech.md), [`structure.md`](../.kiro/steering/structure.md) | Configured. Written after the stack settled, so later sessions get the rules from the start |
| Steering (file-scoped) | [`media-pipeline.md`](../.kiro/steering/media-pipeline.md) (`lib/media/**`, `scripts/**`, `templates/**`), [`player.md`](../.kiro/steering/player.md) (`components/player/**`, `components/creator/**`) | Configured |
| Agent Skills | [`wish-dread-media-qa`](../.kiro/skills/wish-dread-media-qa/SKILL.md), [`wish-dread-release-check`](../.kiro/skills/wish-dread-release-check/SKILL.md) | Configured. Every script they name exists and was run in the session (`check:templates`, `check:loud`, `check:release`, the Vitest and Playwright suites) |
| Community design skills | `.kiro/skills/`: `frontend-design`, `web-design-guidelines`, `building-components`, `vercel-react-best-practices`, `vercel-composition-patterns`, `agent-browser`, `before-and-after`, and the UI UX Pro Max set (`ui-ux-pro-max`, `design`, `design-system`, `brand`, `slides`, `banner-design`, `ui-styling`), copied from other repositories | Configured. Only the `web-design-guidelines` rules (a partial grep review of `app/` and `components/`) and one `ui-ux-pro-max` search were run. The search suggested an unrelated Swiss minimal style for a horror brief, so it was not used. The others were not run. They are excluded from lint (`eslint.config.mjs`) because they ship their own scripts |
| Spec change before code | Requirement 29 and task 14 in the spec files, then the backdrop code | **Exercised.** The cinematic backdrop was written into `requirements.md`, `design.md` and `tasks.md` first, as `docs/TEAM.md` asks |
| Custom agent | [`qa-release-reviewer.md`](../.kiro/agents/qa-release-reviewer.md): `tools: read, shell`, shell allow-list for checks only, `fs_write` denied | Configured. Its instructions were **exercised** through a built-in subagent (see below) |
| Hooks | [`template-manifest-check.json`](../.kiro/hooks/template-manifest-check.json) (PostFileSave on the manifest or a bundled clip → `npm run check:templates`), [`spec-task-kiro-check.json`](../.kiro/hooks/spec-task-kiro-check.json) (PostTaskExec → `npm run check:kiro`) | Configured. Created with Kiro's hook tool. Not fired in the build session |

## What Kiro actually did

1. **Spec first.** The clarify phase found no existing project and asked two questions (stack, email provider). The first requirements draft was missing the full brief. Kiro's review caught the guessed fields, and the requirements were regenerated: 28 requirements with stable IDs. The design phase checked the free-tier limits against official pages (table in [DEPLOYMENT.md](DEPLOYMENT.md)). A later review found that the Vercel cron must be **GET with a Bearer token**, not POST. The spec was fixed before any code depended on it.
2. **Switching vendors through the spec.** When the team asked to move from Neon to Supabase, Kiro updated requirements, design and tasks together and re-reviewed them. It added a new risk (A18: Supabase Free pauses after a week) with a mitigation, which is now the keep-alive query in `lib/cleanup.ts`.
3. **Checkpointed build.** Implementation followed the task order: vertical slice → editor, uploads and audio → email, expiry and demo → verification → Kiro artifacts → docs. Each checkpoint ran lint, typecheck, tests and the template check.
4. **Browser verification.** Playwright ran the required scenarios on Chromium and WebKit at mobile and desktop sizes ([TEST_REPORT.md](TEST_REPORT.md)).
5. **QA review with the agent's own instructions.** The `qa-release-reviewer` agent file was written for this. The build session's workspace root was the home folder, so Kiro did not load the repo's `.kiro/agents/` and invoking the agent by name failed (`Agent 'qa-release-reviewer' not found in registry`). The same prompt, resources and read-only limits were handed to a built-in subagent. It found no blockers and 8 should-fix items, and all were applied:
   - a stuck `processing` upload could never be retried → reclaim after 6 minutes;
   - the stored object size was not re-checked before download → reject above 25 MB;
   - an email adapter exception left a permanent "sending" row → mark failed. The fixed 10-minute bucket became a real sliding window;
   - Skip could race a pending `play()` and restart a hidden clip → ignore `AbortError` and any play outside a playing scene;
   - the WebM codecs did not match requirement 11.2 → VP9/AV1 + Opus;
   - the mock label was only on the mailbox page → it is now also on the stored message;
   - a short client publish id could leak another card's link → 22 or more characters required;
   - `HASH_SALT` silently fell back in production → now required.
   It also prompted a CORS fallback for the attenuated jumpscare and a signed-URL lifetime capped at the card's expiry.
6. **Hooks.** Kiro's hook tool wrote the files into the session's workspace root (the home folder). They were moved into the repo's `.kiro/hooks/`, and `npm run check:kiro` validates them.

## One bug the workflow caught

**WebKit could not play WebM uploads, and the creator lost typing before hydration.** The spec's verification scenario 2 requires every built-in/upload combination to play on Safari. The Playwright WebKit projects failed the WebM greeting combo and several creator flows. The traces showed two causes:

1. WebKit on this platform does not play VP9 WebM, and older iPhones don't either.
2. Typing into the server-rendered form before React hydrated was wiped.

Fixes: every processed clip is now MP4 H.264/AAC (WebM is re-encoded once, MP4 video is copied), and the creator exposes a hydration marker that tests wait for. After the fix, all eight combo runs pass on `webkit-mobile` and `webkit-desktop`. See [`lib/media/process.ts`](../lib/media/process.ts) and [`tests/media.test.ts`](../tests/media.test.ts) ("converts WebM into MP4 H.264/AAC for Safari").

## Reproduce

Open the repo folder itself as the Kiro workspace, so `.kiro/` loads.

| To | Do |
|---|---|
| Read the plan | Open `.kiro/specs/wish-and-dread/tasks.md` in the Kiro spec view |
| Run a skill | Type `/wish-dread-media-qa` or `/wish-dread-release-check` in chat |
| Use the agent | Choose `qa-release-reviewer` in the agent picker, then ask for a "full review" |
| Fire the manifest hook | Change a `durationMs` in `templates/manifest.json` and save. The hook runs `npm run check:templates` and names the broken entry. Undo the change |
| Run hook checks directly | `npm run check:templates`, `npm run check:kiro` |
| Validate all Kiro files | `npm run check:kiro` |
