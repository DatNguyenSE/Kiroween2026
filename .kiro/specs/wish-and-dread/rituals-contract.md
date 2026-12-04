# Rituals contract (shared by every agent; written by the lead)

Repository: d:\ADMIN\Documents\Project\Kiroween2026. Branch: feat/rituals. Deadline: 3 days.
A teammate has uncommitted edits in `components/creator/Creator.tsx`, `components/creator/creator.css` and a deleted `components/creator/GhostCarrier.tsx`. Only the agent that owns the Creator in the current wave may touch them, and it must keep its own changes small and separate (new code in new files such as `components/creator/HoldToSeal.tsx` and `components/creator/haunted.css`, a few clearly marked lines in Creator.tsx). Never revert or reformat the teammate's edits. The lead commits only the lead's own hunks of those files.

## Product decisions (final)

- Occasions: Christmas, Halloween, Congrats, and "Something else" (custom, uses the Congrats theme). Anniversary and Birthday are removed everywhere.
- Every card gets a Ritual between the greeting and the ending. The recipient performs a small gesture:
  - Christmas: unwrap a gift (drag to tear the paper, or tap / Enter). Ritual kind `unwrap`.
  - Halloween: knock on a door 3 times (tap / Enter each time). Kind `knock`.
  - Congrats: pull a party popper string (drag down, or tap / Enter). Kind `popper`.
- Wish: gesture -> reward (RITUAL.rewardMs, warm: golden light / friendly ghost with a candy basket saying "Trick or treat!" / confetti) -> Final_Card.
- Dread: gesture -> fake-out (RITUAL.fakeoutMs: box lid opens on darkness / door creaks open on an empty hallway / the popper fizzles "pfft" and one streamer droops) -> a second button ("Look inside" / "Close the door" / "Pull it again") -> the scare starts INSIDE that click handler -> Final_Card.
- Until the first gesture, the ritual screen is identical for Wish and Dread (same markup, same text). The recipient never picks the mood.
- Dread animated cards after the second gesture: the words bleed into the Ghost_Text, the Card_Jumpscare lunges within 1.5 s of the gesture, the paper burns black, then the dark letter shows the Ghost_Text in blood. Order: scare -> bleed -> burn -> dark (total stays card.transitionMs).
- Halloween Dread becomes an animated card (kind `card`, theme `halloween`) with its own scare art (a carved jack-o'-lantern) and dark letter. Congrats stays video in both moods.
- Ghost_Text: `ghostTwin(text, theme, recipientName)` in `lib/cards/ghost.ts`, rule-based, pure. Shown only during Dread playback and in the Dread Creator. Never in the envelope, email, page title or link preview.
- Timed_Duration (server, Creator meter and check:templates must agree; one helper `lib/cards/duration.ts`):
  - Wish: greeting + RITUAL.rewardMs
  - Dread: greeting + RITUAL.fakeoutMs + scare (video: + LIMITS.transitionAddedMs; card: scare = card.transitionMs)
  - The time the recipient takes to act is NOT counted (it is user-paced, nothing plays).
  - Animated card letters: card.durationMs = 6000 for all four card templates. Christmas Dread total = 6000 + 1500 + 6000 = 13.5 s.

## lib/config.ts (Task 4 adds)

```ts
/** The Ritual between the greeting and the ending (Requirement 41). */
export const RITUAL = {
  /** Show the hint when the recipient has not acted for this long. */
  hintAfterMs: 4000,
  /** Wish: the reward after the gesture. Counted in the Timed_Duration. */
  rewardMs: 2500,
  /** Dread: the fake-out after the first gesture. Counted in the Timed_Duration. */
  fakeoutMs: 1500,
  /** Halloween: knocks needed to open the door. */
  knocks: 3,
  /** Drag distance in px that completes a tear or a pull when the pointer is released. */
  dragThresholdPx: 90,
} as const;
```

## lib/rituals.ts (Task 4, pure, importable by server and client)

```ts
export type RitualKind = "unwrap" | "knock" | "popper";
export function ritualFor(theme: string): RitualKind | null; // christmas->unwrap, halloween->knock, congrats->popper, else null
/** Fixed playback the ritual adds to the Timed_Duration. */
export function ritualAddedMs(mood: "wish" | "dread", ritual: RitualKind | null): number; // null -> 0, wish -> rewardMs, dread -> fakeoutMs
```

## Player machine (Task 4, components/player/player-machine.ts)

- Scene gains `"ritual"`. PlayerState gains `ritual: RitualKind | null`.
- `playerStateFor(hasScare, kind = "video", ritual: RitualKind | null = null)`. With `ritual = null` every existing behavior and test stays unchanged.
- `cardFrom: "start" | "scare" | "afterRitual"`.
- New events: `LETTER_ENDED` (card kind, scene card, cardFrom start, ritual set -> scene ritual; otherwise ignored) and `RITUAL_DONE` (scene ritual only: Wish -> final; Dread video -> jumpscare; Dread card -> scene card with cardFrom "afterRitual").
- `GREETING_ENDED` with a ritual -> ritual (transitioning false).
- `TRANSITION_START` is ignored when a ritual is set (the ritual wait must look the same in both moods).
- `SKIP` works from ritual. `CONTINUE` after a broken greeting goes to ritual when one is set.
- `OPEN_AT_SCARE` (jumpscare preview) bypasses the ritual, as today.
- `RESET` keeps ritual. `scenePlaysMedia("ritual")` is null.

## Ritual components (components/player/rituals/)

Task 4 builds the shell and simple stubs. Tasks 9 to 11 replace the stub visuals only.

```ts
export type RitualStep = "wait" | "reward" | "dud" | "again";
export interface RitualProps {
  mood: Mood;
  reduced: boolean;
  sfx?: (name: SfxName) => void;
  /**
   * Wish: called by a timer after the reward.
   * Dread: called SYNCHRONOUSLY inside the second button's click handler, so the Player can start
   * the scare video in the same user activation (iOS).
   */
  onDone: () => void;
}
```

DOM contract (tests rely on it):
- Root: `<div class="ritual ritual-{kind}" data-testid="ritual" data-ritual="{kind}" data-step="{step}">`. No mood attribute or mood-dependent text before the first gesture.
- Main control: `<button type="button" data-testid="ritual-action">`, autofocus on mount, at least 44 px, English name ("Unwrap the gift", "Knock on the door", "Pull the popper"). Click, tap, Enter and Space all count as one gesture. A drag counts only on pointerup past RITUAL.dragThresholdPx (a shorter drag springs back); a completed drag must not count twice with the click that follows.
- Dread second control: `<button type="button" data-testid="ritual-again">` ("Look inside", "Close the door", "Pull it again"), shown at step `again`, receives focus.
- Hint: `<p data-testid="ritual-hint">` after RITUAL.hintAfterMs without action at steps wait and again.
- A `role="status"` live region announces progress ("Knock 2 of 3.", "The gift is open.").
- Reduced motion: same steps, opacity-only changes.
- The ritual is rendered inside the Player stage, above the frozen video or the resting letter, below the Player controls. Mute and Skip stay visible.

## SFX names (Task 6, components/player/sfx.ts)

Existing: open, whoosh, burn, sting. New: tear, knock, creak, pop, chime, fizzle. Each under 3 s, within Peak_Cap and Short_Term_Limit, generated by scripts/generate-sfx.ts.

## Ghost twin (Task 5, lib/cards/ghost.ts)

```ts
export type GhostTheme = "christmas" | "halloween" | "congrats";
export function ghostTwin(text: string, theme: GhostTheme, recipientName: string): string;
```

## Rules for every agent

- English only. Follow `.kiro/steering/*.md` (tech, structure, product, player, media-pipeline).
- Limits only in `lib/config.ts`. No `new Date()` in expiry logic. No logging of names or message text.
- Touch only the files your task owns. Do not run `npm run verify`, `npm run e2e`, `npx playwright`, `npm run dev` or anything that starts a server or uses `.local-db/`. Run `npx vitest run <your test file>` and `npx tsc --noEmit` (ignore errors in files you do not own; other agents work in parallel).
- Do not commit. Do not run git commands that change state. The lead commits.
- End with a short report: files changed, checks run with results, anything another task must do.


## Wave 2 additions (lead, after checkpoint 1)

- Dread animated cards after the second gesture now run: scare (Card_Jumpscare lunges at once, 1.1 s) -> bleed (the letter returns and its words bleed into the Ghost_Text, 1.1 s) -> burn to black (2.3 s) -> dark letter with the Ghost_Text in blood (1.5 s). Total stays card.transitionMs (6000). The jumpscare preview starts at the same scare.
- Every card Template letter is 6000 ms. Halloween Dread is an animated card: `{ theme: "halloween", durationMs: 6000, transitionMs: 6000 }`.
- `RitualProps` gains `onStep?: (step: RitualStep) => void` (the Player uses it to darken the stage at the Dread fake-out).
- Ghost_Text in Dread video cards (Congrats): at the fake-out the opening text morphs into the Ghost_Text in blood red, and it stays faintly over the scare clip.
- `lib/sample-card.ts#sampleCard(occasion, mood, text)` builds an in-memory card from the manifest (used by review pages and the judges' letter).

## Eyes: how to look at the UI

A teammate's dev server runs on http://localhost:3000 from this same folder and hot-reloads every saved file. Do not start or stop servers. Review pages (dev only):
- `http://localhost:3000/dev/rituals?kind=unwrap|knock|popper&mood=wish|dread` : one Ritual alone in a stage.
- `http://localhost:3000/dev/cards?occasion=christmas|halloween|congrats&mood=wish|dread` : the full Player with a sample card (envelope -> Open Letter -> greeting -> ritual -> ...).

Screenshot helper (writes `.local-shots/review/<name>.png`, then open the PNG with your file read tool to SEE it):

```
npx tsx scripts/shot.ts "http://localhost:3000/dev/rituals?kind=knock&mood=dread" --size=390x844 --until=ritual --shot=knock-wait --click=ritual-action --click=ritual-action --click=ritual-action --wait=1800 --shot=knock-again
```
Steps: `--wait=ms`, `--click=<testid>`, `--press=<key>`, `--drag=<testid>:<dx>:<dy>`, `--until=<testid>`, `--scene=<name>`, `--shot=<name>`, plus `--size=WxH`, `--browser=webkit`, `--reduced`. Check both 390x844 and 1280x800. If the page shows a compile error because another agent is mid-edit, wait 20 s and retry.

## Costume Contest art direction (for every visual task)

The Kiroween Costume Contest rewards a haunting, polished interface that elevates the experience. Each Ritual is a small illustrated scene, not a form control:
- Hand-built SVG and CSS in the style of the existing card art (`components/player/card-art.tsx`, `card-art-halloween.tsx`, `animated-card.css`, the landing art). Layered depth, soft light, gentle particles, textured paper, rich but limited palettes. No emoji, no clip-art look, no AI-video artifacts.
- The wait step is charming and identical in both moods, with a clear affordance (the bow wiggles, the string sways, the door knocker glints) and the control label in the readable UI font.
- Wish payoff: warm, delightful, earned. Dread fake-out: quiet, wrong, ominous (a held breath), so the scare that follows lands.
- Motion: ease-out, 200 to 600 ms for interactions, slower for atmosphere. No more than 3 flashes per second. Reduced motion: opacity-only.
- Readable on phones: controls at least 44 px, contrast at least 4.5:1, nothing overflows at 360 px wide.


## Image policy (team decision, 2026-12-01 evening)

The team wants pictures of the real world, never AI slop. The quality bar is the landing hero `public/mood/scene/garden-dread.webp` (deep navy night, one red moon accent, warm amber pumpkin glow, low fog, rich detail). Rules for every new picture:

- Real photographs from free sources whose license allows use, modification and redistribution in this open-source repo: Unsplash (Unsplash License), Pexels (Pexels License), Pixabay (Content License), or Wikimedia Commons files under CC0, CC BY or CC BY-SA (attribution required). Open the photo page and confirm the license before using it. No AI-generated images, no watermarked or editorial-only images, no recognizable faces of real people as the scare, no brands or logos.
- Find photos with web search, then download the full-size file with PowerShell `Invoke-WebRequest -OutFile` (Unsplash: `https://unsplash.com/photos/<id>/download?force=true`; Pexels: the `images.pexels.com/photos/<id>/...` URL). Keep originals in `.local-shots/photo-src/` (ignored by Git).
- Process with `sharp` (installed) in a script you own, for example `scripts/prepare-photos-<topic>.ts`: crop to the target composition, resize (longest side 1600 px for full-stage art, 2000 x 1000 for banners), color-grade the set so it feels like one world, export WebP quality 78 to 82, each file under 350 KB. Output in `public/photo/<topic>/`.
- A Dread twin is the SAME photo graded for night and dread (darker, colder, desaturated, vignette, optional real fog or moon photo composited with screen or multiply), so Wish and Dread keep one composition, like the garden twins. Motion stays in code (CSS and canvas over the photo).
- Record every photo in `docs/attributions/<topic>.md` as a table row: output file, what it shows, photographer, source page URL, license. The docs agent merges these into `docs/ATTRIBUTIONS.md`.
- Before you finish, look at every output picture with your read tool next to `garden-dread.webp` and drop anything that looks cheap, stocky, over-saturated or AI-like.

## Where things live (for a new session on another machine)

- This contract: `.kiro/specs/wish-and-dread/rituals-contract.md` (tracked). The `.tmp/` copy is local only.
- The lead's handoff, status and next waves: `docs/HANDOFF.md`.


## Hard budget (every worker agent, to avoid endless loops)

- At most 3 improve-and-look screenshot rounds. After round 3, stop polishing and report.
- At most 4 web searches per subject and 2 download attempts per photo or clip; then pick another source or report the gap.
- If the same command fails twice with the same error, stop retrying it and report the error.
- Never wait in a loop for another agent's work. If something you need is missing, report it.
- Finish within about 25 minutes of work. Partial work plus an honest report beats a long loop.


---

# Spirit board sprint (decided 2026-12-02, replaces the Dread ritual and the Dread clips)

## Product decisions (final)

- Safety relaxed by the team: severed hand, blood, heavy shake, louder sound and hiding Skip during the scare are allowed. Two limits stay because they cause real harm: no more than 3 flashes in any one second (photosensitive seizures), and the existing audio peak cap (`AUDIO` in `lib/config.ts`; sounds may be as loud as the cap allows).
- Wish is unchanged: envelope, Open Letter, the letter, the final card.
- Dread new flow:
  1. The envelope looks exactly like the Wish one. The recipient taps Open Letter.
  2. It refuses: the seal holds, the envelope shudders, a candle gutters. A spirit board (our own design; never use the trademark "Ouija" in UI or docs, say "spirit board") slides onto the table under the envelope with the Sender's clue, for example "Spell the name of the one who sent this." Text: "The letter opens only when the spirits spell the word."
  3. The recipient moves the planchette letter by letter (drag; resting on a letter for `SPIRIT.dwellMs` selects it; tapping a letter or typing on a keyboard also works). The planchette is possessed: it sometimes drifts by itself toward the wrong letters, whispers rise, the candles lean.
  4. A wrong letter: the planchette slams, the candles die, about 1 s of silence, then the Hand_Scare (kind `wrong`).
  5. The whole word right: the seal cracks, the envelope opens, the letter rises with the opening text for about 2 s, then the Hand_Scare anyway (kind `tooEasy`).
  6. Hand_Scare: a realistic 3D severed hand (pale grey skin, veins, black dirty nails, stitches at the wrist, wet blood) bursts out of the envelope, crawls fast toward the camera like a spider with twitching fingers, leaps, and slams its palm on the screen. At impact: the glass cracks from the palm, a bloody handprint smears down, the screen shakes hard, slam plus scream sound. Blackout. Then blood text: `wrong`: "Wrong, {name}." / `tooEasy`: "Did you really think it would be that easy, {name}?", with the Ghost_Text below.
  7. Then two buttons: "Try again" (back to the board, the next scare is faster) and "Read the letter" (the final card). After `tooEasy`, only "Read the letter".
- The Dread Template clips and the Dread rituals are no longer played. Dread cards keep their template slots in the data so publishing and the 30 s check stay unchanged. Wish keeps its rituals.

## Data (Spec and server agent)

- `cards.spirit_word` varchar(12) and `cards.spirit_clue` varchar(80), nullable, Dread only. Word: 3 to 12 letters A to Z after normalizing (trim, remove diacritics, uppercase, remove spaces). Default when blank: the sender name normalized if it has 3 to 12 letters, else "BOO". Clue default: "Spell the name of the one who sent this." when the word came from the sender name, else "The spirits want a word."
- `PlayableCard.spirit: { word: string; clue: string } | null` (null for Wish).
- Cleanup and expiry clear both columns like the other message fields.
- The judge demo: word "KIRO", clue "Spell the name of the spirit who helped build this."

## Components and DOM contract

- `components/player/spirit/SpiritBoard.tsx` (Spirit board agent):
  `<SpiritBoard word clue reduced sfx onResult={(r: "right" | "wrong") => void} />`, rendered inside the Player stage area, full width on phones.
  Testids: root `spirit-board` with `data-progress` (letters done) and `data-state` (`asking|drifting|right|wrong`), `spirit-clue`, `planchette`, `spirit-letter-<A..Z>` (each a real button), `spirit-spelled` (the letters spelled so far), and a visually hidden text input `spirit-type` for keyboard users. `onResult` fires once.
- `components/player/hand/HandScare.tsx` (3D hand agent):
  `<HandScare kind="wrong" | "tooEasy" speed={1 | 1.4} reduced sfx onImpact onDone />`, a fixed full-viewport overlay (portal to `document.body`, z-index 1000) with a three.js canvas. `onImpact` fires at the palm slam; `onDone` about 400 ms later. Export `preloadHand()` (loads the model, textures and compiles shaders) so the Player can call it when the board appears. WebGL missing or failing: a 2D fallback with the same timing. Testid `hand-scare`, `data-phase` (`emerge|crawl|leap|impact`).
- `components/player/scare/ImpactOverlay.tsx` (Scare effects agent):
  `<ImpactOverlay kind recipientName ghostText reduced onTryAgain onRead />`, fixed full-viewport (z-index 1001), started at the impact: cracked glass radiating from the palm area (center), a bloody handprint that smears down, shake (CSS on `document.documentElement` for about 0.6 s), then blackout, then the blood text and the buttons `scare-retry` (hidden for `tooEasy`) and `scare-read`. Testid `impact-overlay`, `data-phase` (`impact|black|message`).
- Sound names to add (Scare effects agent, `scripts/generate-sfx.ts` and `components/player/sfx.ts`): `whisper` (loopable 3 s), `heartbeat` (loopable), `scrape` (planchette on wood), `candleout`, `crawl` (fast wet finger taps), `slam` (palm on glass with crack), `scream` (short distorted shriek). All inside the audio cap.
- `lib/config.ts` gets a `SPIRIT` block (owned by the Spec and server agent): `dwellMs: 700`, `driftEveryMs: 4500`, `silenceBeforeScareMs: 1000`, `tooEasyHoldMs: 2000`.

## Horror direction for the Hand_Scare (3D hand agent)

- Reference feel: a severed hand under one hard spotlight on a dark table, then chaos. It must be genuinely frightening, not cute.
- Model: a rigged hand with a free license that allows redistribution (MIT, CC0 or CC BY), for example the WebXR input profiles `generic-hand` glTF (MIT, rigged with finger joints, available on npm `@webxr-input-profiles/assets` or unpkg), or any CC0/CC BY rigged hand downloadable without login. Record it in `docs/attributions/hand.md`.
- Look: physically based skin (grey-blue undertone, subsurface-like warm edge, veins and dirt in a procedural or CC0 texture, roughness variation, wet blood with clearcoat near the stump), black broken nails, crude stitches. One hard spotlight from above, deep shadows, slight fog, film grain and chromatic aberration in post. Darkness hides CG: never show the hand in flat light.
- Motion: fingers twitch inside the torn envelope, the hand flips out, spider crawl with fast irregular finger steps and head-bob camera shake, a pause of 150 ms, then a leap straight at the lens with motion blur and the palm filling the screen.
- Runs at 60 fps on a mid-range phone; total download under 3 MB; shaders compiled in `preloadHand()`.

## Ownership in wave A (no overlaps)

| Agent | Owns |
|---|---|
| Spec and server | `.kiro/specs/**`, `.kiro/steering/product.md`, `db/schema.ts`, `drizzle/**`, `lib/cards/types.ts`, `validate.ts`, `service.ts`, `lib/cleanup.ts`, `lib/demo.ts`, `lib/sample-card.ts`, `lib/config.ts` (SPIRIT block), `tests/**` |
| 3D hand | `components/player/hand/**`, `public/models/hand/**`, `app/dev/hand/**`, `package.json` dependencies (three, @react-three/fiber, @react-three/drei, @react-three/postprocessing if needed), `docs/attributions/hand.md` |
| Spirit board | `components/player/spirit/**`, `public/photo/spirit/**`, `scripts/prepare-photos-spirit.ts`, `app/dev/spirit/**`, `docs/attributions/spirit.md` |
| Scare effects and sounds | `components/player/scare/**`, `scripts/generate-sfx.ts`, `components/player/sfx.ts`, `public/sfx/**`, `public/photo/scare/**`, `app/dev/scare/**`, `docs/attributions/scare.md` |

Wave B (after A): Player integration and state machine, the Dread Creator fields (secret word and clue; hide the clips step in Dread), e2e. Each wave A agent builds a dev page (`/dev/hand`, `/dev/spirit`, `/dev/scare`, off in production) so it can be seen and screenshotted on its own. Budget: at most 4 screenshot rounds for the 3D hand, 3 for the others; finish within about 40 minutes.


## Spirit board sprint, wave B (lead, after wave A)

Built in wave A (commit `8db3c4b`), real APIs:
- `PlayableCard.spirit: { word: string; clue: string } | null` (Dread always set).
- `<SpiritBoard word clue reduced sfx sfxLoop? onResult />` in `components/player/spirit/SpiritBoard.tsx`. It fills its parent (give it a real height). `onResult("wrong")` fires inside the user's click or key handler; `onResult("right")` when the planchette reaches GOODBYE (at most 2.6 s later). Letters under the planchette cannot be clicked: tests type into `spirit-type` or tap uncovered letters. `spirit-type` is focused on mount only for fine pointers.
- `<HandScare kind speed reduced sfx onImpact onDone />` in `components/player/hand/HandScare.tsx` plus `preloadHand()`. It plays `crawl`, `whoosh` and `slam` itself. The clock starts once the scene is ready (2D fallback after 3 s or without WebGL). `data-render` is `3d` or `2d`.
- `<ImpactOverlay kind recipientName ghostText reduced onTryAgain onRead />` in `components/player/scare/ImpactOverlay.tsx`. Phases impact 1500 ms, black 450 ms, message (untimed). It plays no sound: the Player plays `scream` at `onImpact`.
- `sfx.loop(name, level) => { stop(fadeMs?), setLevel(level) }` and `isSfxName(name)` in `components/player/sfx.ts`. SpiritBoard wants `sfxLoop={(n) => (isSfxName(n) ? sfx.loop(n, 0) : null)}`.

Dread Player flow to build (Player integration agent):
- `sealed` -> Open Letter tap (unlock sound) -> scene `refuse` (about 900 ms: the envelope shudders, the seal holds, sfx `candleout` or a soft knock; Wish never enters it) -> scene `board` (SpiritBoard over the table under the envelope; call `preloadHand()` on entering) -> on `wrong`: `SPIRIT.silenceBeforeScareMs` of silence (stop loops, dim) -> scene `hand` (HandScare kind `wrong`, speed 1 on the first scare and 1.4 after a retry) -> at `onImpact`: play `scream`, mount ImpactOverlay -> scene `aftermath` (overlay message) -> `scare-retry` returns to `board` (fresh board, keep the attempt count) or `scare-read` goes to `final`.
- On `right`: scene `opened` (the seal cracks, the letter rises with the opening text, `SPIRIT.tooEasyHoldMs`) -> scene `hand` kind `tooEasy` -> overlay -> `final` only.
- Skip and Mute: visible in `board` and `opened`; hidden during `hand` and the overlay impact and black phases; the overlay buttons are the way forward. Skip from `board` goes to `final`.
- The jumpscare preview in the Creator (`startAt="jumpscare"`) jumps straight to scene `hand` kind `wrong`, then the overlay, then `final`.
- Dread no longer plays template clips or rituals. Wish keeps its current flow.

Ownership in wave B:
| Agent | Owns |
|---|---|
| Player integration | `components/player/Player.tsx`, `player-machine.ts`, `tests/player-machine.test.ts`, `components/player/SealedLetter.tsx` (refuse animation only), `app/globals.css` (player section only), `components/player/spirit/spirit.css` (layout only, if needed) |
| Dread creator | new `components/creator/SpiritFields.tsx`, minimal marked lines in `components/creator/Creator.tsx` (word and clue fields in the words step of Dread; hide the clips step in Dread; preview buttons "Preview the wrong answer" and "Preview the right answer"), `components/creator/haunted.css` |
| E2E | `e2e/**` |


---

# Gift box sprint (decided 2026-12-03, replaces the envelope and sealed letter screen)

## Product decisions (final, from the user)

- The recipient no longer gets an envelope. They get a **gift box** with a **card on top**. One box design per occasion (Christmas, Halloween, Congrats; Something else uses Congrats). The box and card look EXACTLY the same in Wish and Dread before the first interaction: a normal, beautiful gift, never scary.
- The card on top shows "For {name}", the opening text and "From {sender}" (or "From someone who knows you"). Twist-free.
- Background (both moods): a neutral, slightly dark warm tone like street-light at night (sodium-amber glow from above fading into warm charcoal). Not a street scene, just the color and light mood. CSS variables on the Player root: `--box-light` (0 to 1). Starts at about 0.55.
- **Wish:** tap "Open the box" -> the lid lifts, light spills out, the background brightens (`--box-light` toward 1), an occasion surprise appears (Christmas: snow and a warm glow with a small star; Halloween: candy and a small friendly ghost; Congrats: confetti burst), then the final card.
- **Dread:** tap "Open the box" -> the lid will not lift (it shudders, a lock clicks). The view moves down onto the lid (top-down, the lid fills the stage); the wrapping paper on the lid peels and burns away and reveals a spirit board engraved in the lid with the sender's clue. The recipient must spell the secret word on it.
  - 3 tries, NO visible lives indicator.
  - Wrong letter 1: a sound (scratch from inside the box plus a low thud), the background darkens a step (`--box-light` 0.55 -> 0.35), the box shakes once, a few letters of the card text bleed.
  - Wrong letter 2: a louder sound (rattle and knocking from inside), darker again (-> 0.15), the ribbon turns blood red, half of the card text becomes the Ghost_Text.
  - Wrong letter 3: silence for `SPIRIT.silenceBeforeScareMs`, near black (-> 0.03), then the Hand_Scare bursts out of the box -> ImpactOverlay "Wrong, {name}." -> "Try again" (resets the 3 tries, the next hand is faster) or "Read the letter".
  - A wrong letter is rejected and does not reset the letters already spelled.
  - Right word (any try): the lock opens, the lid lifts, the card shows the opening text for `SPIRIT.tooEasyHoldMs`, then the Hand_Scare anyway (`tooEasy`) -> "Read the letter" only.
- Kept from before: the 3D hand, ImpactOverlay, sounds, Ghost_Text, the spirit word and clue data, the Dread creator fields, Wish rituals are no longer used (the box opening replaces them). Two safety limits stay: at most 3 flashes per second, the audio peak cap.

## Contracts (wave 1)

`components/player/box/GiftBox.tsx` (Box agent):
```tsx
<GiftBox
  theme="christmas" | "halloween" | "congrats"
  mood="wish" | "dread"
  stage="closed" | "opening" | "open" | "locked" | "board" | "burst"
  misses={0 | 1 | 2 | 3}
  recipientName senderName /* null = anonymous */ cardText ghostText
  reduced sfx={(name: string) => void}
  onOpenRequest={() => void}   /* the "Open the box" button */
  onOpened={() => void}        /* Wish: after the surprise (about 2.5 s) */
  board={ReactNode}            /* rendered inside the lid area at stage "board" */
/>
```
- `closed`: identical markup in both moods. Button `data-testid="open-box"` "Open the box", at least 44 px, autofocus. Root `data-testid="gift-box"` with `data-stage`, `data-theme`, `data-misses`. Card `data-testid="box-card"`.
- `opening` / `open` (Wish only): lid lifts, light, surprise, `onOpened` after about 2.5 s.
- `locked` (Dread, about 1.2 s): shudder, lock click, then the camera moves onto the lid and the paper peels (the Player switches to `board` when done; GiftBox calls `onOpened` at the end of `locked` too, so the Player knows).
- `board`: the lid fills the stage top-down; `board` children fill the lid's engraved panel; `misses` drives the box shake, ribbon color and card bleed (the card stays visible at the edge of the lid or as a tag).
- `burst`: the lid blows open (the Player mounts HandScare over it).
- Reduced motion: opacity-only changes.

`components/player/spirit/SpiritBoard.tsx` changes (Board agent): new props `lives={3}`, `onMiss={(misses: number) => void}`, and `variant="lid"` (no own table, candles or background; it fills its parent panel, engraved into the box lid wood). A wrong letter calls `onMiss(n)`, rejects the letter, keeps the spelled letters, and play continues; at the `lives`-th miss call `onResult("wrong")`. `data-misses` on the root. Keep every existing testid.

Sounds (Box agent adds to `scripts/generate-sfx.ts` and `components/player/sfx.ts`): `scratch` (inside the box), `thud`, `rattle` (box shaking with knocks), `lockclick`, `lidlift` (cardboard lid lifting), `paperpeel`.

`lib/config.ts`: `SPIRIT.lives: 3` and `BOX = { startLight: 0.55, missLight: [0.35, 0.15, 0.03], openLight: 1, lockedMs: 1200, wishSurpriseMs: 2500 }` (Spec agent).

## Ownership (wave 1)

| Agent | Owns |
|---|---|
| Box | `components/player/box/**`, `public/photo/box/**`, `scripts/prepare-photos-box.ts`, `scripts/generate-sfx.ts`, `components/player/sfx.ts`, `public/sfx/**`, `app/dev/box/**`, `docs/attributions/box.md` |
| Board | `components/player/spirit/**`, `app/dev/spirit/**` |
| Spec | `.kiro/specs/wish-and-dread/requirements.md`, `design.md`, `tasks.md`, `.kiro/steering/product.md`, `lib/config.ts` (SPIRIT.lives and the BOX block only), `docs/HANDOFF.md` (START HERE section only) |

Wave 2 (lead, after wave 1): Player integration and the machine (scenes for the box flow and `misses`), `--box-light` background, e2e updates, UI review, docs.


## Gift box sprint, wave 2 (lead)

Built in wave 1 (commit `e23fe85`): `GiftBox` (`components/player/box/GiftBox.tsx`, testids `gift-box` with `data-stage`, `data-theme`, `data-misses`; `box-card`; `open-box` "Open the box", autofocus, only at `closed`; `onOpened` fires `BOX.wishSurpriseMs` after `opening` for Wish and `BOX.lockedMs` after `locked` for Dread; the board children fade in 1.45 s into `board`; GiftBox fills its parent, min height 480 px) and `SpiritBoard` with `lives`, `onMiss`, `variant="lid"` (`data-misses`; it follows `--box-light`).

Player flow to build (Player agent):
- Every card (Wish and Dread, all kinds) starts at scene `box` (GiftBox `closed`) instead of the envelope. Nothing plays before "Open the box"; the tap unlocks sound.
- Wish: tap -> GiftBox `opening` -> `onOpened` -> `final`. `--box-light` 0.55 -> 1 during the opening. Wish no longer plays the greeting clip or a ritual.
- Dread: tap -> `locked` -> `onOpened` -> `board` (SpiritBoard `variant="lid"`, `lives={SPIRIT.lives}`, in the `board` prop) -> `onMiss(n)`: GiftBox `misses=n`, `--box-light` = `BOX.missLight[n-1]` -> at the third miss (`onResult("wrong")`): stop loops, `--box-light` `BOX.missLight[2]`, silence `SPIRIT.silenceBeforeScareMs`, GiftBox `burst`, HandScare `wrong` -> ImpactOverlay -> Try again (fresh board, misses 0, light 0.55, the next hand faster) or Read the letter -> `final`. Right word -> GiftBox shows the card with the opening text (`opened` scene, `SPIRIT.tooEasyHoldMs`) -> `burst` + HandScare `tooEasy` -> overlay -> `final`.
- The jumpscare preview in the Creator jumps to the hand as now.
- Background: the Player root sets `--box-light` and paints a warm street-light tone: `radial-gradient(ellipse at 50% -10%, rgba(255,170,90,calc(var(--box-light)*0.55)), transparent 60%), linear-gradient(#1d1611, #0d0a08)` with a smooth transition (600 ms), for both moods; the page around the Player uses the same tone.
- Mute and Skip visible at `board` and `opened`, hidden during `burst`, the hand and the overlay. Skip from `box` is not offered (nothing plays); from `board` it goes to `final`.
- Keep the old envelope, ritual and video code compiling but unreachable; leave a comment.

Ownership (wave 2):
| Agent | Owns |
|---|---|
| Player | `components/player/Player.tsx`, `player-machine.ts`, `tests/player-machine.test.ts`, `app/globals.css` (player and page background rules), `components/player/box/box.css` (layout fixes only) |
| E2E | `e2e/**` |


---

# Wooden box and the lying demon (decided 2026-12-03, replaces the paper gift box flow)

Skills: every visual worker loads `skill::frontend-design` and `skill::ui-ux-pro-max` (style "skeuomorphism": real materials, multi-layer shadows, grain, tactile motion 300 to 500 ms). The user's bar: it must look like a real photographed object, never AI slop.

## The scene (both moods)

- A dark wooden table seen from above at a slight angle, lit by two candles (the look of `public/photo/spirit/table.webp` with the candles of the spirit board). Background, box and board all live on this one table.
- On the table: a **3D wooden box** (three.js) with the **card lying on its lid**. Before the first tap the scene is identical in both moods.
- Box per occasion (CC0 materials from Poly Haven; record them in `docs/attributions/box3d.md`):
  - Christmas: dark walnut, carved fir branches and pine cones, brass corners, red velvet lining.
  - Halloween: black ebony, carved pumpkins and bats, rusted iron hinges, plum velvet lining.
  - Congrats: light oak, carved laurel wreath, gold inlay border, cream silk lining.
- Lighting: the two candles are the key lights (warm, flickering gently, soft shadows of the box on the table through a shadow-catcher plane), a faint cool fill. Real PBR wood (albedo, normal, roughness), carved detail through normal or displacement maps, brass and iron metalness, velvet with sheen. Film grain and slight vignette. No flat light, no plastic look.

## Wish

Tap "Open the box" -> the lid swings open on its hinges with a real wood creak, warm light from inside, the room brightens (`--box-light` 0.6 -> 1), a realistic surprise rises from the box (Christmas: real-looking snowflakes with depth and a small star ornament; Halloween: wrapped candies tumbling and a small friendly sheet ghost; Congrats: paper confetti with physics, curling and catching light) -> the final card. Physically believable motion only (gravity, drag, depth of field), never cartoon.

## Dread

1. Tap "Open the box" -> the lid jolts but stays shut (a lock clicks), the room slowly grows gloomy over about 2 s (candles burn lower, light 0.6 -> 0.3, deeper vignette, cold tint).
2. The **KeyModal** opens in its `locked` state: "This box needs a key.", a key input that is blurred and disabled (it cannot be used yet), and one button "Summon the demon". No Skip anywhere in the Dread flow; Mute stays.
3. "Summon the demon" -> the modal closes and the spirit board slides onto the table between the candles (the original table board, `variant="table"`).
4. The **demon spells the password REVERSED**: the planchette moves by itself, letter by letter (for "POD" it goes D, O, P), about 900 ms per letter, each letter glows, a whisper per letter. Two small blood-ink hints on the board: "Don't trust the demon." and "The opposite of a lie is the truth.". During the spelling the board's entry strip is blurred and locked.
5. Then the strip unlocks and the recipient enters exactly N letters (N = word length) by tapping letters, dragging the planchette or typing. When N letters are in: equal to the word -> right; otherwise -> wrong (entering the demon's reversed word is the trap).
6. Wrong (on the board, or later in the modal): silence `SPIRIT.silenceBeforeScareMs`, the Hand_Scare, the ImpactOverlay with ONLY "Try again" (no Skip, no Read the letter). Try again -> back to step 3 (the board, the demon spells again); the next hand is faster.
7. Right on the board -> the KeyModal opens in its `unlocked` state (input enabled, focused, button "Open the box"). Wrong key -> step 6. Right key -> the lid swings open, the card rises with the opening text for `SPIRIT.tooEasyHoldMs`, then the Hand_Scare `tooEasy` -> the ImpactOverlay with only "Read the letter" -> the final card ("Prank someone else").
8. The password is the Sender's secret word (`card.spirit.word`), the clue is shown on the board as now.

## Contracts (wave 1)

`components/player/box3d/WoodBox.tsx` (Box3D agent), loaded with `next/dynamic` and `ssr: false`:
```tsx
<WoodBox theme mood stage="closed" | "locked" | "opening" | "open" | "lettered" | "burst"
  light={0..1} recipientName senderName cardText reduced sfx onOpenRequest onOpened />
```
- Root `data-testid="wood-box"` with `data-stage`, `data-theme`, `data-render` (3d or 2d). The card on the lid is DOM text projected onto the lid or a texture; it must stay readable at 360 px (`data-testid="box-card"` on an accessible DOM copy of the card text). Button `open-box` "Open the box" (DOM, at least 44 px, autofocus, only at `closed`).
- `opening`/`open` (Wish surprise, `onOpened` after `BOX.wishSurpriseMs`), `locked` (lid jolt and lock click, `onOpened` after `BOX.lockedMs`), `lettered` (Dread: lid open, the card raised with the opening text), `burst` (lid blown open for the hand).
- `preloadWoodBox()` export. WebGL failure: a 2D fallback with the same testids built from a real photo of a wooden box. Reduced motion: no swinging, opacity only.
- The table and candles background: `components/player/box3d/Table.tsx` (`<Table light={0..1}>{children}</Table>`), used by the Player for every box and board scene, so the box and the board share one table.

`components/player/key/KeyModal.tsx` (Key agent):
```tsx
<KeyModal state="locked" | "unlocked" length={number} reduced sfx onSummon onSubmit={(value: string) => void} />
```
- A real modal (`role="dialog"`, `aria-modal`, focus trapped, returns focus). Looks like a small chalkboard card cut from the top of the greeting card's back for the occasion (holly and a bauble for Christmas, webs, the moon and bats for Halloween), with chalk lettering and chalk blanks for the letters, not a web form. No chain, padlock or keyhole (team decision 2026-12-03). Testids `key-modal` with `data-state`, `key-input` (disabled and blurred when locked), `key-summon` ("Summon the demon", only when locked), `key-submit` ("Open the box", only when unlocked). The input accepts letters only, uppercases, max `length`; submit on Enter.

`components/player/spirit/SpiritBoard.tsx` changes (Board agent):
- New props `demonWord` (the word to spell reversed), `entry="free" | "after-demon"` (default free = current behavior), `onEntered={(value: string) => void}` (fires once when N letters are in; with `entry="after-demon"` the board no longer judges letters one by one).
- Demon phase: the planchette moves by itself to each letter of the reversed word (about 900 ms per letter, whisper and knock), the letters light up in the strip as the demon's answer, then clear. Two small blood-ink hints: "Don't trust the demon." and "The opposite of a lie is the truth.". The strip `spirit-spelled` is blurred and locked during the demon phase (`data-phase="demon" | "entry"`).
- Entry phase: the recipient enters exactly N letters; then `onEntered(value)`.
- Keep all testids. Table variant look is the reference look (the user likes it).

## Ownership (wave 1)

| Agent | Owns |
|---|---|
| Box3D | `components/player/box3d/**`, `public/models/box/**`, `public/textures/box/**`, `scripts/prepare-box-assets.ts`, `app/dev/box3d/**`, `docs/attributions/box3d.md`, `package.json` (dependencies only, if needed) |
| Key | `components/player/key/**`, `app/dev/key/**` |
| Board | `components/player/spirit/**`, `app/dev/spirit/**` |

Wave 2 (lead): Player integration and machine, spec and docs, e2e, UI review.


## Wooden box, wave 2 (lead)

Built in wave 1 (commit `9b0cc97`):
- `components/player/box3d/WoodBox.tsx` (`WoodBox`, `preloadWoodBox(theme?)`), `Table.tsx` (`<Table light reduced>{children}</Table>`, `candleSpots(w, h)`). WoodBox must fill the same box as its Table. Testids `wood-box` (`data-stage`, `data-theme`, `data-render`), `box-card`, `open-box` (only at `closed`). Wish `onOpened` after `BOX.wishSurpriseMs`; locked `onOpened` after `BOX.lockedMs`.
- `components/player/key/KeyModal.tsx` (`state`, `length`, `reduced`, `sfx`, `onSummon`, `onSubmit`); portals to body at z-index 950 (below HandScare 1000); submit only when all N letters are in. Testids `key-modal` (`data-state`), `key-input`, `key-summon`, `key-submit`.
- `SpiritBoard` props `demonWord`, `entry="after-demon"`, `onEntered(value)`; `data-phase` demon or entry; the demon takes 700 ms + 900 ms per letter + 800 ms; testids `spirit-replay`/`spirit-clear` (dev and entry).

Player flow (Player agent):
- Every card starts at scene `box`: `<Table light>` with `<WoodBox stage="closed">` (identical in both moods). The "Open the box" tap unlocks sound.
- Wish: `opening` (light 0.6 -> 1) -> `onOpened` -> `final` (the existing Wish final card with the open box softly behind, as now).
- Dread:
  1. `locked` (WoodBox `locked`; over about 2 s the Table light falls 0.6 -> 0.3) -> `onOpened` -> scene `keyLocked`: KeyModal `locked` over the table.
  2. `key-summon` -> scene `board`: the table SpiritBoard (`variant="table"`, `entry="after-demon"`, `demonWord` = word, the clue) on the same Table (the WoodBox stays at the back or moves aside, dimmed). No Skip anywhere in Dread; Mute stays.
  3. `onEntered(value)`: value === word -> scene `keyOpen` (KeyModal `unlocked`); otherwise -> wrong.
  4. KeyModal submit: value === word -> scene `lettered` (WoodBox `lettered`, `SPIRIT.tooEasyHoldMs`) -> HandScare `tooEasy` -> ImpactOverlay with ONLY "Read the letter" -> `final`. Otherwise -> wrong.
  5. Wrong (board or modal): light 0.03, silence `SPIRIT.silenceBeforeScareMs`, WoodBox `burst`, HandScare `wrong` -> ImpactOverlay with ONLY "Try again" (ImpactOverlay gets a prop that hides "Read the letter"; ImpactOverlay already hides retry for `tooEasy`) -> scene `board` again (fresh board, the demon spells again), the next hand faster.
- Remove the old paper GiftBox and the lid board from the flow (keep the files compiling but unreachable).
- Creator previews: "Preview the wrong answer" jumps to the hand as now; "Preview the right answer" plays the full flow.

Ownership (wave 2):
| Agent | Owns |
|---|---|
| Player | `components/player/Player.tsx`, `player-machine.ts`, `tests/player-machine.test.ts`, `components/player/scare/ImpactOverlay.tsx` (the hide-read prop only), `app/globals.css` (player rules), `components/player/box3d/box3d.css` (layout only) |
| E2E | `e2e/**` |
| Spec | `.kiro/specs/wish-and-dread/requirements.md`, `design.md`, `tasks.md`, `.kiro/steering/product.md`, `docs/HANDOFF.md` (START HERE only) |


---

# Carton box sprint (decided 2026-12-03, replaces the wooden box and the key-before-board flow)

## Decisions (final, from the user)

- Two occasions only: **Christmas** and **Halloween** (Congrats and Something else are dropped from the box flow).
- One room per theme: the team's dark room with a pale tablecloth table lit from above, dressed for Christmas or Halloween (`public/photo/carton/table-{theme}.webp`, wide screens `table-wide-{theme}.webp`; same table position as the plain `table.webp`, team decision 2026-12-04).
- On the table: a real **carton box** from the team's own photos (`public/photo/carton/*`, built by `scripts/prepare-carton.ts`). Christmas: a green pine garland wraps the box. Halloween: a plain carton. Before the first tap the scene is identical in both moods.
- Image policy exception: the head peeking from the box is a photo made by the team for this project (the user confirmed it), recorded in `docs/attributions/carton.md`.
- **Wish:** tap "Open the box" -> the two side flaps fold open (3D) -> a realistic surprise rises from inside (Christmas snow and a small star; Halloween candies and a small friendly ghost) -> the final card.
- **Dread:**
  1. Tap "Open the box" -> the box stays shut (a small jolt) -> the KeyModal opens `locked` ("This box needs a key.", input blurred and disabled, button "Summon the demon"). Room light dims slowly.
  2. "Summon the demon" -> the box slides back to the far end of the table (smaller, dimmer) and the spirit board (table look of branch `dat`, with its candles) slides in at the front of the table.
  3. The recipient spells exactly N letters on the board (`entry="spell"`): nothing is judged on the board; the spirit pulls the planchette gently toward wrong letters.
  4. After the N-th letter the board slides away, the box comes back to the front, and the KeyModal opens `unlocked`. The recipient types the key (all N letters) and submits ONCE.
  5. Wrong key: the box flaps open by themselves, the head rises slowly from inside and stares for at least 2 s, then the Hand_Scare, then the ImpactOverlay with ONLY "Try again" (no Skip, no Read). Try again -> back to step 2 (board), the next hand faster.
  6. Right key: the flaps open, the letter (card) rises in front of the viewer with the opening text for about 2 s, it drops, the box is shut again, about 1 s pause, the head rises and stares about 2 s, then the Hand_Scare `tooEasy`, then the ImpactOverlay with ONLY "Read the letter", then the final card ("Prank someone else").
- No Skip anywhere in Dread; Mute stays.

## CartonScene contract (Carton agent)

`components/player/carton/CartonScene.tsx`:
```tsx
<CartonScene theme="christmas" | "halloween" mood="wish" | "dread"
  stage="closed" | "jolt" | "opening" | "open" | "back" | "front" | "head" | "lettered" | "letterDrop" | "burst"
  light={0..1} recipientName senderName cardText reduced sfx
  onOpenRequest onStageDone={(stage) => void} board={ReactNode} />
```
- `closed`: the box on the table with the card lying on top (`box-card`, readable at 360 px) and the button `open-box` "Open the box" (DOM, at least 44 px, autofocus). Identical markup in both moods.
- `jolt` (Dread, about 600 ms): the box jumps a little, `sfx("thud")`, then `onStageDone("jolt")`.
- `opening` (Wish): the flaps fold open (CSS 3D on `flap-left`/`flap-right` from `box-open-body`), the surprise, `onStageDone("opening")` after `BOX.wishSurpriseMs`.
- `back`: the box slides to the far end of the table (smaller, darker) and `board` children render at the front of the table; `front`: the box returns to the front (board gone), `onStageDone("front")` when settled (about 900 ms).
- `head`: the flaps open by themselves (creak), the head rises slowly behind the front wall (head layer masked by `box-open-front`), the fingers grip the edge, a held stare with a tiny tilt, `onStageDone("head")` after about 2500 ms (2000 ms of stare).
- `lettered`: flaps open and the card rises in front of the viewer with the opening text, `onStageDone("lettered")` after `SPIRIT.tooEasyHoldMs`.
- `letterDrop`: the card falls back, the flaps close, `onStageDone("letterDrop")` after about 1000 ms (the pause before the head).
- `burst`: dark, the hand is mounted by the Player on top.
- `light` dims everything (the room and the box). Root `data-testid="carton"` with `data-stage`, `data-theme`.
- Reduced motion: opacity only, same timings.

## SpiritBoard (Board agent): `entry="spell"` is built (no demon, no judging, gentle pull toward wrong letters, `onEntered(value)` after N letters).

## Ownership

| Agent | Owns |
|---|---|
| Carton | `components/player/carton/**`, `public/photo/carton/**`, `scripts/prepare-carton.ts`, `app/dev/carton/**`, `docs/attributions/carton.md` |
| Player (wave B) | `components/player/Player.tsx`, `player-machine.ts`, `tests/player-machine.test.ts`, `app/globals.css` (player rules), `components/player/scare/ImpactOverlay.tsx` (props only) |
| Occasions (wave B) | `lib/cards/types.ts`, `lib/cards/defaults.ts`, `lib/templates.ts`, `templates/manifest.json`, `lib/cards/service.ts` (theme fallback only), `components/landing/**`, `components/creator/Creator.tsx` (occasion chips only), tests that depend on occasions |
| E2E (wave B) | `e2e/**` |
