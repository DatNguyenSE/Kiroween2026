---
inclusion: always
---

# Product: Wish & Dread

Tagline: "A little wish. A little terror." Kiroween 2026, Costume Contest category.

An accountless web app that turns a celebration (Christmas, Halloween, Congrats, or "Something else", which uses the Congrats theme) into a short personalized horror greeting.

The site wears a costume: `/` looks like an ordinary white card maker, with one spider hanging in a corner. The Sender picks a mood (Requirements 30 to 34):

Every card arrives as a **gift box with a card on top** (Requirements 49 to 51): one box design per occasion (Something else uses Congrats). The card shows "For {name}", the opening text and "From {sender}" (or "From someone who knows you"). The background is a warm street-light tone at night, driven by `--box-light` (0 to 1, values in `BOX` in `lib/config.ts`, starting at 0.55).

- **Wish** ("Create a card"): gift box → "Open the box" → the lid lifts, light spills out, the background brightens → the occasion surprise (Christmas snow, glow and a star; Halloween candy and a friendly ghost; Congrats a confetti burst) → final card with "Make your own card" (links to `/`). No horror anywhere. The old Wish Rituals are no longer played.
- **Dread** (pull the spider, or click or press Enter on it; Requirements 45 to 51): the site unmasks into its horror look. The recipient flow is: gift box (identical to Wish) → "Open the box" → the lid will not lift (shudder, lock click) → the view moves onto the lid, the wrapping paper peels and burns away → a spirit board engraved in the lid with the Sender's clue → the Recipient spells the secret word with a possessed planchette (drag and rest, tap a letter, or type).
  - 3 tries (`SPIRIT.lives`), with no visible lives indicator. A wrong letter is rejected and keeps the letters already spelled.
  - Miss 1: a scratch and a thud inside the box, the room darkens (0.35), the box shakes, a few card letters bleed. Miss 2: a louder rattle and knocking, darker (0.15), the ribbon turns blood red, half the card text becomes the Ghost_Text. Miss 3: 1 s of silence, near black (0.03), then the Hand_Scare bursts out of the box, then "Wrong, {name}." with the Ghost_Text, and "Try again" (resets the tries, faster scare) and "Read the letter".
  - The whole word right on any try: the lock opens, the lid lifts, the card shows the opening text for 2 s, then the Hand_Scare anyway, then "Did you really think it would be that easy, {name}?" with only "Read the letter".
  - Then the final card with "Prank someone else" (links to the Dread creator).
- The Hand_Scare: a 3D severed hand bursts out of the box, crawls at the camera, leaps and slams its palm on the screen (cracked glass, bloody handprint, shake, slam and scream, blackout).
- The secret word is 3 to 12 letters A to Z after normalizing. Blank means the sender name (if it gives 3 to 12 letters and the card is not anonymous), else "BOO". Say "spirit board" in UI and docs, never a trademarked board name.
- Each occasion has one Wish and one Dread Template (Requirements 35 to 40). Cards keep their Template Slots in the data (publishing and the 30 s check are unchanged); the box flow does not play the Dread clips.
- The Ghost_Text is a rule-based dark twin of the opening text (Requirement 42). The Dread creator wears its own costume, including hold to seal (Requirement 43). `/demo` is a Christmas Dread letter to the judges (Requirement 44).

## Rules that must not regress

- English everywhere: UI, errors, email, docs.
- The gift box and its card, email, page title and social preview never reveal the twist and never warn about a jumpscare.
- Nothing plays before "Open the box". That tap turns sound on (49.7). Mute and Skip to Message are reachable everywhere except during the Hand_Scare (leap to blackout, 48.2). Skip goes straight to the final card.
- The box and card look identical in both moods before the first interaction (49.3): same markup, same text, same light. The gift box (one per occasion), title and link preview image look identical for the Wish and Dread cards of an occasion. The Recipient never picks the mood.
- The Dread board never shows how many tries are left (51.4).
- The final card is untimed and has exactly one action: "Make your own card" for Wish, "Prank someone else" for Dread.
- Anonymous cards never show the sender name in the email or the recipient view.
- Timed playback is at most 30 s, enforced on the server from verified durations. The server formula is unchanged (greeting, fixed ritual time and scare) and is an upper bound for the box flow. The time the Recipient takes to act is not counted.
- Ghost_Text never appears before "Open the box" or outside Dread playback and the Dread Creator. The secret word and clue never appear in a URL, the closed box, the email, the title or the link preview, and are cleared on expiry.
- "Open the box" and the spirit board have a click and keyboard alternative. Mute and Skip to Message stay visible while the box opens and during the spirit board.
- Cards expire exactly 7 days after publishing. Expired page text: "This surprise has expired", with no call to action.
- Safety was relaxed by the team (Requirement 48): the Hand_Scare may show a severed hand, stitches, wet blood, a hard shake and a loud slam and scream. Two limits stay because they prevent real harm: at most 3 flashes in any one second everywhere (photosensitive seizures), and every sound within the audio peak cap and short-term limit in `AUDIO` (hearing damage). Reduced motion replaces the crawl, leap, shake, lid camera move and paper peel with opacity changes. The unmasking stays stylized. The spider pull always has a click and keyboard alternative.
- No accounts, no admin dashboard. The judge demo (`/demo`) is controlled only by `DEMO_ENABLED`.

Source of truth for requirements: #[[file:.kiro/specs/wish-and-dread/requirements.md]]
