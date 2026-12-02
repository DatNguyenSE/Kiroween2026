# How Kiro was used

Everything below is tracked in Git under [`.kiro/`](../.kiro/). "Exercised" means it ran while the project was built. "Configured" means the file exists and is valid (`npm run check:kiro`) but we have no record of it running.

| Feature | Files | Status |
|---|---|---|
| Spec workflow | [`requirements.md`](../.kiro/specs/wish-and-dread/requirements.md), [`design.md`](../.kiro/specs/wish-and-dread/design.md), [`tasks.md`](../.kiro/specs/wish-and-dread/tasks.md) | **Exercised.** Kiro's spec workflow ran clarify → requirements → design → tasks → review, and the build followed `tasks.md` in its checkpoint order. The spec then grew from 28 to 44 requirements (see "Spec evolution") |
| Steering (always) | [`product.md`](../.kiro/steering/product.md), [`tech.md`](../.kiro/steering/tech.md), [`structure.md`](../.kiro/steering/structure.md) | Configured, kept in step with the spec. `product.md` was rewritten for the moods, the rituals, sound on at Open Letter and stylized blood |
| Steering (file-scoped) | [`media-pipeline.md`](../.kiro/steering/media-pipeline.md) (`lib/media/**`, `lib/uploads/**`, `scripts/**`, `templates/**`, `public/templates/**`), [`player.md`](../.kiro/steering/player.md) (`components/player/**`, `components/creator/**`, `lib/layout.ts`) | Configured |
| Steering (manual) | [`lead-handoff.md`](../.kiro/steering/lead-handoff.md): pulls in [`docs/HANDOFF.md`](HANDOFF.md) and the rituals contract with `#lead-handoff` | Configured. Written so a new session on another machine can continue as the lead |
| Shared contract file | [`rituals-contract.md`](../.kiro/specs/wish-and-dread/rituals-contract.md) | Configured, and read by every worker agent in the waves below. It fixes the product decisions, the function signatures, the DOM test contract, the image policy and a hard budget for each agent |
| Agent Skills | [`wish-dread-media-qa`](../.kiro/skills/wish-dread-media-qa/SKILL.md), [`wish-dread-release-check`](../.kiro/skills/wish-dread-release-check/SKILL.md) | Configured. Every script they name exists and was run during the build (`check:templates`, `check:loud`, `check:release`, the Vitest and Playwright suites) |
| Community design skills | `.kiro/skills/`: `frontend-design`, `web-design-guidelines`, `ui-ux-pro-max`, `agent-browser` and others, copied from other repositories | Configured. They are listed as resources of the `ui-costume-reviewer` agent. Earlier, only a partial `web-design-guidelines` review and one `ui-ux-pro-max` search were run. They are excluded from lint (`eslint.config.mjs`) |
| Custom agent: QA | [`qa-release-reviewer.md`](../.kiro/agents/qa-release-reviewer.md): `tools: read, shell`, shell allow-list for checks only, `fs_write` denied | Configured. Its instructions were **exercised** through a built-in subagent (see "QA review") |
| Custom agent: UI review | [`ui-costume-reviewer.md`](../.kiro/agents/ui-costume-reviewer.md): `tools: read, shell`, shell allowed only for `npm run review:tour`, `npx tsx scripts/shot.ts`, the `ui-ux-pro-max` search and read-only Git; `fs_write` denied | **Exercised.** It ran the screenshot tour, read the PNGs back and returned a scorecard and fixes that became wave 4 (commit `c3ba204`) |
| Parallel agent waves | A lead agent plus worker agents, one owner per file per wave, all reading the contract file | **Exercised.** Commits `9c808c8`, `0711a63`, `932af30`, `dff80b7`, `c3ba204` |
| Hooks | [`template-manifest-check.json`](../.kiro/hooks/template-manifest-check.json) (PostFileSave on the manifest or a bundled clip → `npm run check:templates`), [`spec-task-kiro-check.json`](../.kiro/hooks/spec-task-kiro-check.json) (PostTaskExec → `npm run check:kiro`) | Configured. Created with Kiro's hook tool. We have no recorded run of either hook firing; the underlying commands run in `npm run verify` |

## Spec evolution

The spec changed before the code every time the product changed. Old criteria stay in the file, marked, so tasks and evidence keep their IDs.

| Step | What changed in the spec |
|---|---|
| Requirements 1 to 28 | The first spec: sealed letter, two clips, 30 s server limit, audio caps, email, 7-day expiry, cleanup, judge demo, verification |
| Requirement 29 | Cinematic backdrop video behind `/`, `/create` and `/demo` (task 14). Built, then **retired** on 2026-12-01 and kept for traceability |
| Requirements 30 to 34 | Wish and Dread moods: the friendly landing page, the spider pull that unmasks it, a Creator per mood, the same envelope for both moods, the link preview image |
| Requirements 35 to 40 | Occasion themes, animated cards drawn in the browser, the card fly-in for video, theme envelopes, sound on with the Open Letter tap, stylized blood allowed, landing banners per occasion. Anniversary and Birthday were later removed and their criteria marked |
| Requirements 41 to 44 | Rituals (unwrap, knock, pull a popper), the Ghost_Text, the haunted Dread Creator with hold to seal, and `/demo` as a letter to the judges. Each lists the older criteria it changes in a table |

## Parallel agent waves (rituals sprint)

For Requirements 41 to 44 the work was split between one lead agent and parallel worker agents.

- The lead talked to the team, wrote the spec changes and [`rituals-contract.md`](../.kiro/specs/wish-and-dread/rituals-contract.md), reviewed diffs, ran the full checks and made every commit.
- Each wave had 3 to 6 workers. Each worker prompt started with "read the contract" and listed the files that worker owned. **One owner per file per wave**, so parallel edits never collided.
- Workers ran only `npx tsc --noEmit`, `npx eslint` and `npx vitest run` on their own files. Only the lead ran `npm run verify` and Playwright, because they share port 3100 and `.local-db/`.
- Workers checked their own visuals with `scripts/shot.ts` against the dev server and read the PNGs back.

| Wave | Commit | Delivered |
|---|---|---|
| 1 | `9c808c8` | Anniversary and Birthday removed, ritual state machine, `ghostTwin`, ritual sounds, spec 41 to 44 |
| 2 | `0711a63` | Rituals in the Player, the shared duration helper `lib/cards/duration.ts`, the Halloween Dread card, ritual e2e, the UI review agent |
| 2b | `932af30` | Haunted Dread Creator (hold to seal, Ghost_Text line, spider cursor) and the judges' letter |
| 3 | `dff80b7` | Real-photo Christmas and Halloween cards and rituals, real-footage Congrats clips, three landing banners |
| 4 | `c3ba204` | Fixes from the UI review agent's findings |

[`docs/HANDOFF.md`](HANDOFF.md) records the waves, the owners and the status.

## UI review agent

`ui-costume-reviewer` judges the interface against the Costume Contest goal. It runs `npm run review:tour` ([`scripts/review-tour.ts`](../scripts/review-tour.ts)), which saves fixed screenshots of the landing page, the spider pull, both Creators and all six card flows at 390×844 and 1280×800 into `.local-shots/review/tour/`. It then reads the PNGs back as images, scores each area and lists prioritized fixes. It cannot write files.

After wave 3 its findings became wave 4 (commit `c3ba204`): the greeting is now identical in both moods, the demo header is plain, the Ghost_Text is readable, the payoffs are cleaner, the Wish final page was redone, the photos share one grade, two Halloween photos were replaced, and the spider springs back correctly in Safari. The screenshots are kept locally (`.local-shots/` is ignored by Git), so the scorecard itself is not in the repository.

## What Kiro did earlier

1. **Spec first.** The clarify phase found no existing project and asked two questions (stack, email provider). The first requirements draft was missing parts of the brief. Kiro's review caught the guessed fields and the requirements were regenerated: 28 requirements with stable IDs. The design phase checked free-tier limits against official pages (table in [DEPLOYMENT.md](DEPLOYMENT.md)). A later review found that the Vercel cron must be **GET with a Bearer token**, not POST, and the spec was fixed before any code depended on it.
2. **Switching vendors through the spec.** When the team moved from Neon to Supabase, Kiro updated requirements, design and tasks together. It added a risk (A18: Supabase Free pauses after a week) with a mitigation, now the keep-alive query in `lib/cleanup.ts`.
3. **Checkpointed build.** Implementation followed the task order: vertical slice → editor, uploads and audio → email, expiry and demo → verification → Kiro artifacts → docs. Each checkpoint ran lint, typecheck, tests and the template check.
4. **Browser verification.** Playwright ran the required scenarios on Chromium and WebKit at mobile and desktop sizes ([TEST_REPORT.md](TEST_REPORT.md)).

### QA review

The `qa-release-reviewer` agent file was written for the first release review. In that session the workspace root was the home folder, so Kiro did not load the repo's `.kiro/agents/` and invoking the agent by name failed (`Agent 'qa-release-reviewer' not found in registry`). The same prompt, resources and read-only limits were handed to a built-in subagent. It found no blockers and 8 should-fix items, and all were applied:

- a stuck `processing` upload could never be retried → reclaim after 6 minutes;
- the stored object size was not re-checked before download → reject above 25 MB;
- an email adapter exception left a permanent "sending" row → mark failed, and the fixed 10-minute bucket became a sliding window;
- Skip could race a pending `play()` and restart a hidden clip → ignore `AbortError` and any play outside a playing scene;
- the WebM codecs did not match requirement 11.2 → VP9/AV1 + Opus;
- the mock label was only on the mailbox page → it is now also on the stored message;
- a short client publish id could leak another card's link → 22 or more characters required;
- `HASH_SALT` silently fell back in production → now required.

### One bug the workflow caught

**WebKit could not play WebM uploads, and the creator lost typing before hydration.** Verification scenario 27.4 requires every built-in/upload combination to play on Safari. The Playwright WebKit projects failed the WebM greeting combo and several creator flows. WebKit on this platform does not play VP9 WebM, and typing into the server-rendered form before React hydrated was wiped. Fixes: every processed clip is now MP4 H.264/AAC, and the creator exposes a hydration marker that tests wait for. See [`lib/media/process.ts`](../lib/media/process.ts) and [`tests/media.test.ts`](../tests/media.test.ts) ("converts WebM into MP4 H.264/AAC for Safari").

## Reproduce

Open the repo folder itself as the Kiro workspace, so `.kiro/` loads.

| To | Do |
|---|---|
| Read the plan | Open `.kiro/specs/wish-and-dread/tasks.md` in the Kiro spec view (task 17 is the rituals sprint) |
| Continue as the lead | Attach `#lead-handoff` in chat, or say "Read `docs/HANDOFF.md` and the rituals contract, then continue as the lead" |
| Run a skill | Type `/wish-dread-media-qa` or `/wish-dread-release-check` in chat |
| Run the UI review | Start `npm run dev`, choose `ui-costume-reviewer` in the agent picker and say "full tour" |
| Run the QA review | Choose `qa-release-reviewer` in the agent picker, then ask for a "full review" |
| Fire the manifest hook | Change a `durationMs` in `templates/manifest.json` and save. The hook runs `npm run check:templates` and names the broken entry. Undo the change |
| Run hook checks directly | `npm run check:templates`, `npm run check:kiro` |
