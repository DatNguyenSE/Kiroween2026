# Test report

Run on 2026-11-28 (UTC+7) on Windows 11, Node 24.20.0, local zero-credential setup (PGlite, local storage, mock mailbox). Requirement IDs refer to [requirements.md](../.kiro/specs/wish-and-dread/requirements.md).

## Summary

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass, 0 problems |
| Types | `npm run typecheck` | Pass |
| Unit and integration tests | `npm test` | **67/67 pass**, 11 files ([log](evidence/vitest.txt)) |
| Template manifest | `npm run check:templates` | Pass |
| Loud fixture | `npm run check:loud` | Pass ([evidence](evidence/loud-fixture.json)) |
| Kiro files | `npm run check:kiro` | Pass |
| Docs | `npm run check:docs` | Pass |
| Production build | `npm run build` | Pass (Next.js 16.4.6, Turbopack) |
| Browser end to end | `npm run e2e` | **68/68 pass** in 10.4 min ([log](evidence/e2e-run.txt)) |

Browsers (Playwright 1.65.1): Chromium 1255 and WebKit 2388, each at 390×844 (mobile, touch) and 1280×800 (desktop). That is 17 tests × 4 projects.

## Verification scenarios

| Req | Scenario | How | Expected | Actual |
|---|---|---|---|---|
| 27.1 | Focused unit tests | `npm test`: `cards`, `uploads`, `audio`, `audio-fallback`, `media`, `email`, `cleanup`, `player-machine`, `layout`, `templates`, `demo` | Duration, expiry, audio, idempotency and validation rules hold | Pass, 67 tests |
| 27.2 | Real browsers, mobile and desktop, WebKit | Playwright projects above | All scenarios pass in every project | Pass, 68/68 |
| 27.3 | Anniversary card with bundled clips | `e2e/anniversary.spec.ts` | Edit text. Drag (mouse on desktop, touch pointer events on mobile) and nudge with the keyboard. Jumpscare preview sends no email. Publish. A separate browser context opens the link: sealed letter, no playback before Open Letter, the text in Creepster at the same frame-relative height (±4%) and inside the frame, then greeting → jumpscare → final, "With love, Riley", "Prank someone else" → `/create`. The final card is still there after 3 s, and a reload shows a fresh sealed letter | Pass in all 4 projects. Screenshots: [chromium mobile](evidence/screens/e2e-chromium-mobile-greeting.png), [final](evidence/screens/e2e-chromium-mobile-final.png), [desktop](evidence/screens/e2e-chromium-desktop-greeting.png) |
| 27.4 | Each built-in/upload combination | `e2e/combos.spec.ts` (built-in/built-in, WebM upload/built-in, built-in/landscape MP4 upload, silent MP4 upload/loud MP4 upload) plus `tests/cards.test.ts` (all 4 combinations) | Publishes. Both clips play from the right source (`/templates/` or `/api/cards/…/media/`) | Pass |
| 27.5 | Over 30 s rejected | `e2e/duration.spec.ts`, `tests/cards.test.ts` | A 26 s upload with the 4 s scare shows "3x.x s / 30 s" and "… seconds over the limit". Publish is blocked. An API call with a forged `timedDurationMs` is refused and no card row exists | Pass |
| 27.6 | Loud upload attenuated | `e2e/loud-upload.spec.ts`, `npm run check:loud` | Below the caps after processing. The preview and the recipient get the same file | Before: −5.0 LUFS, +2.0 dBTP, short-term −5.5. After: −14.1 LUFS, −7.5 dBTP, short-term −14.6. Gain −9.0 dB. **Byte-identical** preview and recipient media (sha256 `e4092f00…`, [evidence](evidence/loud-e2e.json)) |
| 27.6 | Silent fallback | `tests/audio-fallback.test.ts` | Unmeasurable audio is removed | Pass: the output has no audio track and `audioSilent = true` |
| 27.7 | Mute, Skip, media failure | `e2e/controls.spec.ts` | Starts muted. Sound On and Mute toggle `muted`. Skip pauses both videos and shows the final card. A deleted jumpscare file shows "could not load", then Read the message leads to the final card. A deleted greeting file shows the error, then Continue goes to the jumpscare | Pass |
| 27.8 | Named and anonymous email, duplicates, provider failure | `e2e/email.spec.ts`, `tests/email.test.ts` | "You have a surprise from Quinn". The link in the mail opens the card. "You have a mystery letter" with no sender name in the mail, sealed letter or final card. Double-click plus a third submit sends one message. A failed send keeps Copy Link and the card working | Pass, **through the local mock mailbox only** |
| 27.9 | 7 days later | `e2e/expiry.spec.ts`, `tests/cards.test.ts`, `tests/cleanup.test.ts` | At exactly +7 days the card and media return 410 before cleanup. The page shows "This surprise has expired" with no link or button. The cron without its secret returns 401. Cleanup deletes only `uploads/…` objects. Template files still serve. Abandoned uploads are deleted after 24 h. A failed delete is retried next run | Pass |
| 27.10 | Demo independent of expiry, switch works | `e2e/expiry.spec.ts` (clock +400 days, demo plays), `tests/demo.test.ts`, production check below | The demo plays with no card created. `DEMO_ENABLED=false` closes it | Pass |

## Other checks

| Req | Check | Result |
|---|---|---|
| 22.1, 22.4 | No horizontal scroll at 360 px on `/`, `/create`, `/demo`. axe finds no serious or critical issues (color contrast excluded, since the video overlays vary) | Pass, `e2e/a11y.spec.ts` |
| 8.10, 22.2 | Recipient flow with the keyboard only (Open Letter is focused, Enter, Tab to Skip) | Pass |
| 8.6 | `prefers-reduced-motion: reduce` turns off the drip animation | Pass |
| 15.1, 15.6 | 2,000 tokens unique and URL-safe. Malformed and unknown tokens look the same | Pass |
| 8.9 | Five reads leave the card row unchanged | Pass |
| 18.6, 16.4, 20.3 | **Production mode** (`next build && next start`, `DEMO_ENABLED=false`): `/demo` shows "The demo is closed", the landing hides the demo button, `/api/test/clock` returns 404, `/api/cron/cleanup` without the secret returns 401, `/dev/mailbox` returns "Not available", publish works, the card page sends `Cache-Control: no-store, private` and `X-Robots-Tag: noindex, nofollow` | Pass (manual commands, 2026-11-28) |
| 12.1–12.3 | A text file renamed `.mp4`, a truncated MP4, HEVC, oversize (declared and actual) and a 26 s clip are rejected with English messages | Pass, `tests/media.test.ts`, `tests/uploads.test.ts` |
| 14.7 | A crashed upload stuck in `processing` is reclaimable. A missing upload stays retryable on the same row | Pass |

## Cinematic backdrop (Requirement 29)

Run on 2026-11-29 (UTC+7), same machine and browsers as above.

| Req | Check | How | Expected | Actual |
|---|---|---|---|---|
| 29.12, 29.14 | Backdrop asset | `npm run backdrop:generate` ([evidence](evidence/backdrop.json)) | Audio within the caps, at most 3 flashes per second, keyframe at 2.15 s | 5.55 s, 1280×720, 1.7 MB. Before: −16.8 LUFS, −1.9 dBTP, short-term −15.8. After (−0.1 dB): −17.0 LUFS, −2.4 dBTP, short-term −16.0. 0 flashes per second. Keyframes at 0 s and 2.167 s |
| 29 | State machine, flash estimate, assets | `tests/backdrop-machine.test.ts` | Every transition, route rule and limit holds | Pass, 18 tests |
| 29.1, 29.2, 29.10 | Gate on `/` | `e2e/backdrop.spec.ts` | Paused at 0 s before Explore. Explore plays with sound, pauses between 2.14 and 2.30 s, then the content and buttons show. Mute works. Reload returns to the gate | Pass in all 4 projects. Screenshots: [gate](evidence/screens/backdrop-chromium-desktop-1-intro.png), [landing](evidence/screens/backdrop-chromium-desktop-2-landing.png) |
| 29.3 | Held frame on `/create` and `/demo` | same | Direct visits sit paused on the 2.15 s frame. Navigating from `/` keeps the same `<video>` element without replaying | Pass in all 4 projects ([create](evidence/screens/backdrop-chromium-desktop-3-create.png), [demo](evidence/screens/backdrop-chromium-desktop-3-demo.png)) |
| 29.4 | No backdrop on a card link | same | `/c/[token]` has no backdrop element | Pass |
| 29.5, 29.8 | Publish outro | same | Form hidden, the rest plays, stops on the last frame, then the share panel shows a `/c/` link | Pass ([outro](evidence/screens/backdrop-chromium-desktop-4-outro.png), [share](evidence/screens/backdrop-chromium-desktop-5-share.png)) |
| 29.6, 29.7, 29.9 | Failed publish, Skip, another card | same | No outro after a validation error. Skip shows the panel at once. "Make another card" returns to the held frame | Pass |
| 29.7 | Video fails to load | same, request aborted | Stills stand in, the gate and the link still work | Pass on Chromium. Skipped on WebKit, where Playwright cannot intercept media requests |
| 29.11 | Reduced motion | same, `reducedMotion: "reduce"` | No gate, content at once, no outro | Pass in all 4 projects |
| 27.2 | Whole suite after the change | `npx playwright test` | Every earlier scenario still passes | **122/124 pass, 2 skipped** (the WebKit video-failure case above), 0 failed, in 13.7 min. 31 tests × 4 projects |
| 23.3 | Lint, types, unit tests, checks, build | `npm run verify`, `npm run build` | All exit 0 | Pass. 85/85 unit tests in 12 files |

The WebKit projects first failed the `/demo` held-frame check (WebKit ignored a seek issued before enough data loaded). After the fix, `e2e/backdrop.spec.ts` passed twice in a row on `webkit-mobile` and `webkit-desktop` (52 passed, 4 skipped as noted above). The shared `publish()` helper now clicks Skip on the outro, so the earlier specs run the real publish path.

## NOT VERIFIED (needs team action)

| Item | Why | How to verify |
|---|---|---|
| Deployed app on Vercel | No Vercel, Supabase or deploy authorization during the build | [DEPLOYMENT.md](DEPLOYMENT.md) steps, then the `wish-dread-release-check` skill, section 3 |
| Supabase adapters (DB over the pooler, signed upload and read URLs, CORS on signed URLs for the attenuated jumpscare) | No credentials. The code compiles and follows the Supabase JS API. The live path never ran | Deploy, upload a clip, publish, play on a phone |
| **Real email through Brevo** | No API key or authenticated domain. Only the adapter's request and response handling is tested, with a stubbed `fetch` | Send to the team's own inbox. Record the date and result here |
| Vercel Cron firing | Needs a deployment | Check Vercel → Cron Jobs logs the day after deploying |
| Video frames in WebKit screenshots | Playwright WebKit on Windows plays the clips (`currentTime` advances, scenes change) but captures a black video frame ([example](evidence/screens/e2e-webkit-mobile-greeting.png)) | Open the demo on a real iPhone (Safari) and on macOS Safari |
| Real devices (iPhone Safari, Android Chrome) and Firefox | Not available in the session | Quang: test on phones and record the result |
| Sound levels by ear | The limits are digital signal measurements | Listen on a phone at normal volume |
| Backdrop sound on a real iPhone | iOS may refuse sound for the publish outro if the unlock inside the tap does not carry over the network call. The code then falls back to muted playback, which Playwright cannot show | Publish a card on an iPhone with sound on and listen for the outro |


## Rituals sprint run (2026-12-02, branch `feat/rituals`)

| Check | Requirements | Command | Expected | Actual | Evidence |
|---|---|---|---|---|---|
| Lint, typecheck, unit tests, templates, Kiro, docs | 27.1, 24.3, 25 | `npm run verify` | exit 0 | exit 0: 158 unit tests in 15 files, 6 templates OK | this run |
| Full browser suite, 4 projects (Chromium and WebKit at 390x844 and 1280x800) | 27.2 to 27.10, 41, 43, 44 | `npx playwright test` | all pass | 163 of 164 passed; the one failure was `landing.spec.ts` "Enter on the spider" on webkit-desktop, a focus check that headless WebKit reports as "inactive" | `docs/evidence/e2e-final.txt` |
| The failing focus check after the fix | 30.6, 30.13 | `npx playwright test e2e/landing.spec.ts -g "Enter on the spider" --project=webkit-desktop --project=webkit-mobile --repeat-each=5` | all pass | 10 of 10 passed | this run |
| Rituals: identical wait screen in both moods, Wish reward, Dread fake-out then scare, keyboard only, drags, Skip and Mute during the ritual, reduced motion | 41.1 to 41.18 | `npx playwright test e2e/rituals.spec.ts` | all pass | passed on all 4 projects | `docs/evidence/e2e-final.txt` |
| Haunted Dread Creator: hold to seal, second click, Enter, Ghost_Text line, Wish unchanged | 42, 43 | `npx playwright test e2e/haunted-creator.spec.ts` | all pass | passed on all 4 projects | `docs/evidence/e2e-final.txt` |
| Judges' letter on `/demo` (Christmas Dread card, ritual, keyboard, reduced motion, expiry independence) | 18, 44 | `e2e/a11y.spec.ts`, `e2e/controls.spec.ts`, `e2e/expiry.spec.ts` | all pass | passed on all 4 projects | `docs/evidence/e2e-final.txt` |
| Visual review against the Costume Contest goal | 41, 43 | `ui-costume-reviewer` agent with `npm run review:tour` (112 screenshots) | findings fixed | 2 blockers (mood visible before the first gesture) and 9 should-fix items fixed in commit `c3ba204` | screenshots in `.local-shots/review/` (local only) |

Not verified in this run: real email delivery (mock mailbox only), the deployed app, the two Congrats Pexels video licenses (Pexels blocks automated reads; confirm in a browser), listening to the six ritual sounds, and a real iPhone.

| Final polish re-run (rituals, preview image, landing, haunted creator, story, a11y) | 33, 41, 43, 27.3 | `npx playwright test` on those six specs, chromium-desktop and webkit-mobile | all pass | 51 passed, 1 skipped (the preview check runs on one project only) | `docs/evidence/e2e-polish.txt` |
