# Handoff: rituals sprint (lead agent notes)

Read this first when you continue the work on another machine or in a new Kiro session. It explains the goal, what is done, how the work is split between agents, and what comes next.

**To resume in Kiro:** check out the branch, then send the lead agent this message: *"Read `docs/HANDOFF.md` and `.kiro/specs/wish-and-dread/rituals-contract.md`, then continue as the lead from the first open wave."* You can also attach the steering file with `#lead-handoff`.

```powershell
git fetch; git checkout feat/rituals; npm install
npm run verify          # lint, typecheck, unit tests, template, Kiro and docs checks
npm run dev             # http://localhost:3000
```

## Goal

Win the Kiroween 2026 **Costume Contest** (a haunting, polished interface that elevates the experience). Deadline: about 3 days from 2026-12-01. Inspiration: SpookBnB (3rd place overall), which won because the judge plays the haunted UI. Our answer: the recipient **performs a small ritual**, and in the Dread mood that same ritual triggers the scare.

## Final product decisions

| Topic | Decision |
|---|---|
| Occasions | Christmas, Halloween, Congrats, and Something else (uses Congrats). Anniversary and Birthday are removed everywhere. |
| Ritual (Req 41) | After the greeting: Christmas unwrap a gift, Halloween knock 3 times, Congrats pull a popper. Wish: warm reward, then the final card. Dread: a quiet fake-out, a second button ("Look inside", "Close the door", "Pull it again"), and the scare starts inside that click. The screen is identical in both moods until the first gesture. |
| Ghost_Text (Req 42) | `lib/cards/ghost.ts#ghostTwin`, rule based. Dread only: shown in the Creator under the opening text and during playback (bleed, dark letter, over the Congrats scare). Never in the envelope, email, title or link preview. |
| Timed_Duration | greeting + RITUAL.rewardMs (Wish) or RITUAL.fakeoutMs + scare (Dread). The wait for the gesture is not counted. One helper: `lib/cards/duration.ts`, used by the server, the Creator meter and `check:templates`. |
| Templates | Christmas card/card, Halloween card/card, Congrats video/video. Card letters are 6 s. |
| Haunted Dread Creator (Req 43) | Hold to seal, spider cursor, ink bleeding from the focused field, cracked-phone preview frame, spooky but informative errors. Wish Creator unchanged. |
| Judges' letter (Req 44) | `/demo` becomes a Christmas Dread card "For the Kiroween judges" from "the Wish & Dread team". |
| Images | Real photographs only (Unsplash, Pexels, Pixabay, Wikimedia CC), graded to match the night garden hero. No AI-generated images. Details in the contract, section "Image policy". |
| Not doing | Scare receipt for the sender (idea D). Optional AI concept builder. |

The spec is the source of truth: `.kiro/specs/wish-and-dread/requirements.md` (Requirements 35 to 44), `design.md` (section "Rituals"), `tasks.md` (task 17).

## How the work is split (multi-agent model)

- **One lead agent** talks to the user, plans, reviews diffs, runs the full checks and commits. Only the lead runs `npm run verify` and Playwright, because they share port 3100 and `.local-db/`.
- **Worker agents** (`general-task-execution`) run in parallel waves of 3 to 6. Each prompt starts with "read `.kiro/specs/wish-and-dread/rituals-contract.md`" and lists the files the agent owns. **One owner per file per wave.** Workers run only `npx tsc --noEmit`, `npx eslint <their files>` and `npx vitest run <their tests>`. They never commit.
- **Eyes:** workers check their visuals with `scripts/shot.ts` against the dev server (`/dev/rituals`, `/dev/cards`, `/dev/art`), then read the PNGs back. See the contract, section "Eyes".
- **UI review agent:** `.kiro/agents/ui-costume-reviewer.md` (read only). It runs `npm run review:tour` (112 screenshots of landing, Creator and all 6 card flows at 390x844 and 1280x800), reads them, and returns a Costume Contest scorecard plus prioritized fixes. Run it after each visual wave; the lead turns its findings into the next wave.
- **QA agent:** `.kiro/agents/qa-release-reviewer.md` (read only) for the final release review.
- **Teammate files:** a teammate has uncommitted work in `components/creator/Creator.tsx`, `creator.css` and a deleted `GhostCarrier.tsx`. Commit only your own hunks of those files (`git apply --cached` with a patch of your hunks), never the teammate's.

## Status

| Task (tasks.md 17.x) | State | Commit |
|---|---|---|
| 17.1 Spec and steering | done | `9c808c8` |
| 17.2 Remove Anniversary and Birthday | done | `9c808c8` |
| 17.3 Ritual contract and state machine | done | `9c808c8` |
| 17.4 Ghost_Text function | done | `9c808c8` |
| 17.5 Ritual sounds (tear, knock, creak, pop, chime, fizzle) | done, not yet listened to by a person | `9c808c8` |
| 17.6 Player integration, duration helper, Halloween Dread card | done | `0711a63` |
| 17.7 Unwrap ritual art | done as drawn SVG; to be redone with real photos | `0711a63` |
| 17.8 Knock ritual and Halloween Dread art | partial (agent stopped mid-way); redo with real photos | `0711a63` |
| 17.9 Popper ritual art | done as drawn SVG and confetti; to be redone with real photos | `0711a63` |
| 17.10 E2E for rituals | written (`e2e/rituals.spec.ts`, all specs updated); checkpoint 2 run in progress | `0711a63` |
| UI review agent and tour | done | `0711a63` |
| 17.11 Haunted Dread Creator | done | `932af30` |
| 17.12 Landing with three occasions | done, real photos | `dff80b7`, `c3ba204` |
| 17.13 Judges' letter | done | `932af30` |
| Wave 3 real photos (Christmas, Halloween, Congrats footage, banners) | done | `dff80b7` |
| Wave 4 UI review fixes (identical greeting in both moods, plain demo header, ghost text contrast, Wish final page, photo regrade, Halloween photo fixes, Safari spider spring) | done | `c3ba204` |

Open checks for the user: confirm the two Congrats Pexels video licenses in a browser (pexels.com/video/3402381 and 6589023) and add the creator names to `docs/attributions/congrats.md`; listen to the six ritual sounds.
| 17.14 Docs and the Kiro story | done | `adf4103` |
| 17.15 Final verification and QA review | done: full suite 163/164 then the one WebKit focus check fixed (10/10); QA review no blockers; second UI review fixes applied; Requirement 33 link preview image added | `adf4103` and the final polish commit |

Known gaps: the Wish/Dread duration e2e has a small margin (check `e2e/duration.spec.ts` after any clip change). `burn.m4a` is 3.4 s (allowed, it is not a ritual sound). The `open` sound's paper rustle is almost silent.

## Spirit board sprint (2026-12-02, replaces the Dread rituals and clips)

Spec: Requirements 45 to 48, task 18, and the "Spirit board sprint" sections of `.kiro/specs/wish-and-dread/rituals-contract.md`.

| Step | State | Commit |
|---|---|---|
| 18.1 Spec and data (spirit word and clue, migration 0003) | done | `8db3c4b` |
| 18.2 3D hand (`components/player/hand/`, three.js, WebXR generic hand, MIT) | done; reviewer horror score about 3 of 5 after one fix round | `8db3c4b`, `63bb064` |
| 18.3 Spirit board (`components/player/spirit/`) | done | `8db3c4b`, `63bb064` |
| 18.4 Impact overlay and horror sounds | done | `8db3c4b`, `63bb064` |
| 18.5 Player integration (refuse, board, opened, hand, aftermath) | done | `5fa5bf3`, `63bb064` |
| 18.6 Dread creator fields (secret word, clue; clips step hidden in Dread) | done | `5fa5bf3` |
| 18.7 E2E (`e2e/spirit.spec.ts` and updated specs) | done; spirit, story, a11y, controls and haunted-creator pass on chromium-desktop and webkit-mobile | `5fa5bf3`, `63bb064` |
| 18.8 UI review and polish | one review and one fix round done; the hand still needs work (freeze pose shows the stump, the impact palm does not look squashed) | `63bb064` |
| 18.9 Docs (Devpost, demo script, judge guide still describe the Dread rituals) | open | |

Dev pages for this sprint: `/dev/hand` (`?at=<ms>` holds a moment after clicking Play), `/dev/spirit`, `/dev/scare`, `/dev/cards?occasion=…&mood=dread`.

Note: commit `c3ba204` also contains a teammate's uncommitted creator edits from the shared folder (the `GhostCarrier.tsx` removal and about 270 lines out of `creator.css`). Check with the teammate that this was intended.

## Next waves (rituals sprint, kept for history)

**Wave 3: real photos and the open features (parallel).**

| Agent | Owns | Delivers |
|---|---|---|
| Christmas photo art | `components/player/rituals/Unwrap.tsx`, `unwrap.css`, `components/player/card-art.tsx`, `public/photo/christmas/**`, `scripts/prepare-photos-christmas.ts`, `docs/attributions/christmas.md` | Gift ritual, Christmas letter, dark letter and scare built on real photos |
| Halloween photo art | `rituals/Knock.tsx`, `knock.css`, `components/player/card-art-halloween.tsx`, `app/dev/art/**`, `public/photo/halloween/**`, `scripts/prepare-photos-halloween.ts`, `docs/attributions/halloween.md` | Door ritual, friendly ghost, empty hallway, Halloween letter, dark letter and scare on real photos |
| Congrats media | `rituals/Popper.tsx`, `popper.css`, `Confetti.tsx`, `public/templates/**`, `templates/manifest.json`, a new clip build script, `docs/attributions/congrats.md`, tests and `e2e/duration.spec.ts` that depend on clip durations | Real-footage greeting and scare clips (through `processClip`, `check:templates` green), popper styled to sit on them |
| Landing | `components/landing/**`, `public/mood/scene/ex-*`, `e2e/landing.spec.ts`, `docs/attributions/landing.md` | Christmas (wide), Halloween and Congrats banners with photo twins, Christmas hero card, chips |
| Haunted Creator | `components/creator/HoldToSeal.tsx`, `components/creator/haunted.css`, minimal marked lines in `Creator.tsx`, `lib/config.ts` (CREATOR block only), `e2e/helpers.ts`, `e2e/haunted-creator.spec.ts` | Requirement 43 and the Ghost_Text line in the Dread Creator |
| Judges' letter | `lib/demo.ts`, `app/demo/page.tsx`, `tests/demo.test.ts`, `e2e/controls.spec.ts`, `e2e/a11y.spec.ts`, `e2e/expiry.spec.ts` | Requirement 44 |

**Wave 4:** run the UI review agent, then a fix wave from its top findings (one owner per file), then review again until the scorecard is 4 or more everywhere.

**Wave 5:** docs agent: merge `docs/attributions/*.md` into `docs/ATTRIBUTIONS.md`; rewrite `docs/DEVPOST.md` (costume angle, rituals, Ghost_Text, real photos; remove stale claims such as "sound starts muted" and "no blood"); `docs/DEMO_SCRIPT.md` (spider pull in the first 15 s, then the Christmas story, then Kiro: spec evolution 29 -> 30-34 -> 41-44, the manifest hook, parallel agent waves, the two review agents; under 3:00); `README.md`, `JUDGE_GUIDE.md`, `KIRO_USAGE.md`, `TEMPLATES.md`.

**Wave 6 (lead):** `npm run verify`, `npm run build`, `npx playwright test` (all four projects), `npm run check:loud`, `npm run check:release`, the QA agent review and its fixes, then `docs/TEST_REPORT.md` from the real runs.

**The user does:** listen to the sounds, record the demo video, deploy, publish the repo, upload to YouTube, submit on Devpost. Agents never deploy or post.

**Cut order if time runs short:** decorative extras of the haunted Creator, then the Creator Ghost_Text line, then the Congrats ritual (set `ritualFor("congrats")` to null).

## Gotchas

- Windows PowerShell: chain with `;`, quote URLs with `&` in them.
- A teammate may run `npm run dev` on port 3000 from the same folder. Next 16 refuses a second dev server in one folder, so the e2e server builds into `.next-e2e` (`NEXT_DIST_DIR`) on port 3100. Agents use port 3000 for screenshots and never start or stop servers.
- The e2e server reuses `.local-db/e2e-pglite`. Delete it for a clean run.
- After editing `templates/manifest.json` run `npm run check:templates` (the project hook also does it on save).
- Dev-only review pages: `/dev/cards`, `/dev/rituals`, `/dev/art`, `/dev/mailbox`. They return "Not available" in production.
