---
inclusion: always
---

# Product: Wish & Dread

Tagline: "A little wish. A little terror." Kiroween 2026, Costume Contest category.

An accountless web app that turns a celebration (Christmas, Halloween, Congrats, or "Something else", which uses the Congrats theme) into a short personalized horror greeting.

The site wears a costume: `/` looks like an ordinary white card maker, with one spider hanging in a corner. The Sender picks a mood (Requirements 30 to 34):

Every card arrives as a **carved wooden box on a dark table lit by two candles**, with the card lying on its lid (Requirements 52 to 54, rendered in 3D with three.js; a photo-based 2D fallback when WebGL fails). One box per occasion: Christmas dark walnut with fir branches and brass corners, Halloween black ebony with pumpkins, bats and iron hinges, Congrats (and Something else) light oak with a laurel wreath and gold inlay. The card shows "For {name}", the opening text and "From {sender}" (or "From someone who knows you"). Real materials and candle light; it must look like a photographed object. The room light is `--box-light` (0 to 1, values in `BOX` in `lib/config.ts`).

- **Wish** ("Create a card"; team decision 2026-12-04): the carton box → "Open the gift" → one cheerful gift-opening sound, the box opens → 2 s later 3, 2, 1 over the open box, the room darker at each number as if a scare were coming → 2 s of dark → one boom and the letter jumps out with the light back. The letter (the final message) is the ending, with only "Make your own card" (links to `/`) under it; no Mute, no Skip and no separate final card then. No horror images, only the fake build-up and the boom.
- **Dread** (pull the spider, or click or press Enter on it): the site unmasks into its horror look. The recipient flow is:
  1. Wooden box (identical to Wish) → "Open the box" → the lid jolts but stays shut, a lock clicks, the room grows gloomy over about 2 s (light about 0.3, candles lower, cold tint).
  2. The key modal opens locked: "This box needs a key.", a blurred disabled key input, and one button "Summon the demon".
  3. The spirit board appears on the same candlelit table with the Sender's clue and two hints on the wall above the box that breathe slowly: "Hint: Do not trust the devil." and "The opposite of a lie is the truth.".
  4. **The demon lies**: the planchette moves by itself and spells the secret word **reversed** (for "POD": D, O, P), about 900 ms per letter, while the entry strip is locked.
  5. The Recipient enters exactly N letters on the board (tap, rest the planchette, or type). Entering the demon's reversed word is the trap.
  6. Wrong on the board: the screen shakes for 0.5 s, the far box cuts straight to the head (1.5 s stare), then a false calm: the box shuts, the board and the room light come back, and 1 s later the hand bursts out at once (team decision 2026-12-04). Wrong in the key modal: near black (0.03), 1 s of silence, the lid bursts, the Hand_Scare, then "Wrong, {name}." with the Ghost_Text and **only "Try again"** (no "Read the letter", no Skip). Try again goes back to a fresh board, the demon spells again, the next hand is faster.
  7. Right on the board: the key modal unlocks (input enabled and focused, "Open the box"). The right key opens the box, a handwritten letter with the final message jumps out and covers the box for 3.5 s (the open box behind it stays empty), then vanishes at once and the head is suddenly there, already up; 1 s later the Hand_Scare anyway, then "Did you really think it would be that easy, {name}?" with only "Prank someone else" (links to the Dread creator). No final card follows on this path (team decision 2026-12-04).
  8. Then the final card with "Prank someone else" (links to the Dread creator).
- The Hand_Scare: a 3D severed hand bursts out of the box, crawls at the camera, leaps and slams its palm on the screen (cracked glass, bloody handprint, shake, slam and scream, blackout).
- The secret word is 3 to 12 letters A to Z after normalizing. Blank means the sender name (if it gives 3 to 12 letters and the card is not anonymous), else "BOO". Say "spirit board" in UI and docs, never a trademarked board name. `/demo` uses "KIRO", so the demon spells "ORIK".
- Each occasion has one Wish and one Dread Template (Requirements 35 to 40). Cards keep their Template Slots in the data (publishing and the 30 s check are unchanged); the box flow does not play the Dread clips.
- The Ghost_Text is a rule-based dark twin of the opening text (Requirement 42). The Dread creator wears its own costume, including hold to seal (Requirement 43). The Creator has no style step in either mood (team decision 2026-12-04, replaces the Customize editor of Requirement 3): Wish runs who, words, clip, seal; Dread runs victim, words, seal; cards use Auto Style. `/demo` is a Halloween Dread letter to the judges, with the Halloween card on the table (Requirement 44; changed 2026-12-04, was Christmas).

## Rules that must not regress

- English everywhere: UI, errors, email, docs.
- The wooden box and its card, email, page title and social preview never reveal the twist and never warn about a jumpscare.
- Nothing plays before the Recipient touches the card on the table. That tap turns sound on: the card is heard when it is lifted and turned over (changed 2026-12-04, was "Open the box", 52.8).
- Wish: Mute and Skip to Message are reachable throughout; Skip goes straight to the final card.
- Dread: **no Skip to Message anywhere** (54.18). Mute stays reachable everywhere except during the Hand_Scare (leap to blackout). After a wrong answer the only button is "Try again"; after the right key the only action is the "Prank someone else" link.
- The demon always spells the key reversed; only the true word (board, then key modal) opens the box.
- The box, card and table look identical in both moods before the first interaction (52.3): same markup, same text, same light. The box (one per occasion), title and link preview image look identical for the Wish and Dread cards of an occasion. The Recipient never picks the mood.
- The board and the key modal never show how many tries were used or are left.
- The final card is untimed and has exactly one action: "Make your own card" for Wish, "Prank someone else" for Dread.
- Anonymous cards never show the sender name in the email or the recipient view.
- Timed playback is at most 30 s, enforced on the server from verified durations. The server formula is unchanged (greeting, fixed ritual time and scare) and is an upper bound for the box flow. The time the Recipient takes to act is not counted.
- Ghost_Text never appears before "Open the box" or outside Dread playback and the Dread Creator. The secret word and clue never appear in a URL, the closed box, the email, the title or the link preview, and are cleared on expiry.
- "Open the box", the key modal and the spirit board have click and keyboard alternatives. The key modal traps focus and returns it.
- If media fails to load, the error state still offers continue and read-message controls (9.6, 9.7).
- Cards expire exactly 7 days after publishing. Expired page text: "This surprise has expired", with no call to action.
- Safety was relaxed by the team (Requirement 48): the Hand_Scare may show a severed hand, stitches, wet blood, a hard shake and a loud slam and scream. Two limits stay because they prevent real harm: at most 3 flashes in any one second everywhere (photosensitive seizures), and every sound within the audio peak cap and short-term limit in `AUDIO` (hearing damage). Reduced motion replaces the lid swing and jolt, the planchette travel, the crawl, leap and shake with opacity changes. The unmasking stays stylized. The spider pull always has a click and keyboard alternative.
- Images and textures are real photographs or CC0 scanned materials, never AI-generated; each is recorded in the attributions.
- No accounts, no admin dashboard. The judge demo (`/demo`) is controlled only by `DEMO_ENABLED`.

Source of truth for requirements: #[[file:.kiro/specs/wish-and-dread/requirements.md]]
