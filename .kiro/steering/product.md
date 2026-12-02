---
inclusion: always
---

# Product: Wish & Dread

Tagline: "A little wish. A little terror." Kiroween 2026, Costume Contest category.

An accountless web app that turns a celebration (Christmas, Halloween, Congrats, or "Something else", which uses the Congrats theme) into a short personalized horror greeting.

The site wears a costume: `/` looks like an ordinary white card maker, with one spider hanging in a corner. The Sender picks a mood (Requirements 30 to 34):

- **Wish** ("Create a card"): envelope → Open Letter → greeting with personal text → Ritual → a warm reward → final card with "Make your own card" (links to `/`). No horror anywhere.
- **Dread** (pull the spider, or click or press Enter on it; Requirements 45 to 48): the site unmasks into its horror look. The recipient flow is: envelope (identical to Wish) → Open Letter → the envelope refuses to open → a spirit board slides in with the Sender's clue → the Recipient spells the secret word with a possessed planchette (drag and rest, tap a letter, or type).
  - A wrong letter: the planchette slams, the candles die, 1 s of silence, then the Hand_Scare, then "Wrong, {name}." with the Ghost_Text, and the buttons "Try again" (faster scare) and "Read the letter".
  - The whole word right: the seal cracks, the letter rises for 2 s, then the Hand_Scare anyway, then "Did you really think it would be that easy, {name}?" with only "Read the letter".
  - Then the final card with "Prank someone else" (links to the Dread creator).
- The Hand_Scare: a 3D severed hand bursts out of the envelope, crawls at the camera, leaps and slams its palm on the screen (cracked glass, bloody handprint, shake, slam and scream, blackout).
- The secret word is 3 to 12 letters A to Z after normalizing. Blank means the sender name (if it gives 3 to 12 letters and the card is not anonymous), else "BOO". Say "spirit board" in UI and docs, never a trademarked board name.
- The Ritual is one small gesture per occasion (Requirement 41), now in Wish cards only: Christmas, unwrap a gift; Halloween, knock on a door 3 times; Congrats and Something else, pull a party popper.
- Each occasion has one Wish and one Dread Template (Requirements 35 to 40). Christmas and Halloween are animated cards: a letter drawn in the browser. Congrats is a video pair: the card flies out of the envelope and the video plays inside it. Dread cards keep their Template Slots in the data (publishing and the 30 s check are unchanged) but no longer play them.
- The Ghost_Text is a rule-based dark twin of the opening text (Requirement 42). The Dread creator wears its own costume, including hold to seal (Requirement 43). `/demo` is a Christmas Dread letter to the judges (Requirement 44).

## Rules that must not regress

- English everywhere: UI, errors, email, docs.
- The sealed letter, email, page title and social preview never reveal the twist and never warn about a jumpscare.
- Nothing plays before Open Letter. The Open Letter tap turns sound on (39.1). Mute and Skip to Message are reachable everywhere except during the Hand_Scare (leap to blackout, 48.2). Skip goes straight to the final card.
- The envelope (one per occasion), title and link preview image look identical for the Wish and Dread cards of an occasion. The Recipient never picks the mood.
- The final card is untimed and has exactly one action: "Make your own card" for Wish, "Prank someone else" for Dread.
- Anonymous cards never show the sender name in the email or the recipient view.
- Timed playback is at most 30 s, enforced on the server from verified durations. It counts the greeting, the fixed ritual time (Wish reward or Dread fake-out) and the scare. The time the Recipient takes to act is not counted.
- The ritual screen is identical for Wish and Dread until the first gesture.
- Ghost_Text never appears before Open Letter or outside Dread playback and the Dread Creator. The secret word and clue never appear in a URL, the envelope, the email, the title or the link preview, and are cleared on expiry.
- Every ritual gesture and the spirit board have a click and keyboard alternative. Mute and Skip to Message stay visible during the Ritual and the spirit board.
- Cards expire exactly 7 days after publishing. Expired page text: "This surprise has expired", with no call to action.
- Safety was relaxed by the team (Requirement 48): the Hand_Scare may show a severed hand, stitches, wet blood, a hard shake and a loud slam and scream. Two limits stay because they prevent real harm: at most 3 flashes in any one second everywhere (photosensitive seizures), and every sound within the audio peak cap and short-term limit in `AUDIO` (hearing damage). Reduced motion replaces the crawl, leap and shake with opacity changes. The unmasking stays stylized. The spider pull always has a click and keyboard alternative.
- No accounts, no admin dashboard. The judge demo (`/demo`) is controlled only by `DEMO_ENABLED`.

Source of truth for requirements: #[[file:.kiro/specs/wish-and-dread/requirements.md]]
