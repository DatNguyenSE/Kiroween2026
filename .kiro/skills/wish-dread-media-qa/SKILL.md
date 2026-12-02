---
name: wish-dread-media-qa
description: QA for Wish & Dread media. Use when changing clips, the template manifest, uploads, audio limits, the 30-second budget, the shared player, or mobile playback, or before a demo recording.
---

# Wish & Dread media QA

Run these in order from the repository root and report each result. Stop and fix on the first failure.

## 1. Template manifest and the 30-second budget

```
npm run check:templates
```

Passes when every entry in `templates/manifest.json` matches its file (exists, decodes, duration within 100 ms, integrated loudness within 0.6 LU, audio limits met) and each Template's timed playback (greeting + fixed ritual time + scare) is at most 30 s. A failure names the entry, for example `FAIL congrats-dread.greeting: durationMs is ...`.

If clips changed on purpose: `npm run templates:generate`, then re-run the check. Replacement steps: `docs/TEMPLATES.md`.

## 2. Audio caps on the deliberately loud fixture

```
npm run check:loud
```

Passes when the processed `fixtures/loud-scare.mp4` meets: true peak ≤ −1.5 dBTP, short-term max ≤ −14 LUFS, momentary max ≤ −10 LUFS. It writes `docs/evidence/loud-fixture.json`. Copy the before/after line into `docs/TEST_REPORT.md` if the numbers changed.

## 3. Unit tests for pipeline, budget and player

```
npx vitest run tests/audio.test.ts tests/audio-fallback.test.ts tests/media.test.ts tests/cards.test.ts tests/player-machine.test.ts tests/layout.test.ts
```

## 4. Preview parity and mobile playback (browser)

```
npx playwright test e2e/loud-upload.spec.ts e2e/story.spec.ts e2e/controls.spec.ts e2e/combos.spec.ts
```

- `loud-upload` proves the preview and the recipient fetch byte-identical processed media.
- `story` plays the Congrats Dread card through the Ritual and checks text placement relative to the frame on a second browser session.
- Projects: `chromium-mobile`, `chromium-desktop`, `webkit-mobile`, `webkit-desktop`. Add `--project=webkit-mobile` for a quick Safari-engine pass.

## What to report

A short table: check, command, pass/fail, and any measured values. Say clearly when something was not run.
