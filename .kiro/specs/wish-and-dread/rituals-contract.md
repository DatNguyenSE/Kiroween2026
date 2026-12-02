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
