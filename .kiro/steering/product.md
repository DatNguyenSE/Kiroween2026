---
inclusion: always
---

# Product: Wish & Dread

Tagline: "A little wish. A little terror." Kiroween 2026, Costume Contest category.

An accountless web app that turns any celebration (anniversary, birthday, Christmas, Halloween, congrats, custom) into a short personalized horror greeting:

The site wears a costume: `/` looks like an ordinary white card maker, with one spider hanging in a corner. The Sender picks a mood (Requirements 30 to 34):

- **Wish** ("Create a card"): envelope → Open Letter → greeting clip with personal text → final card with "Make your own card" (links to `/`). No horror anywhere.
- **Dread** (pull the spider, or click or press Enter on it): the site unmasks into its horror look, then envelope → Open Letter → greeting clip → the page unmasks → jumpscare → final card with "Prank someone else" (links to the Dread creator).
- Each occasion has one Wish and one Dread Template (Requirements 35 to 40). A Template is a video pair (the card flies out of the envelope and the video plays inside it) or an animated card (a letter drawn in the browser; in Dread its text bleeds, it burns black, a jumpscare lunges, then a dark letter).

## Rules that must not regress

- English everywhere: UI, errors, email, docs.
- The sealed letter, email, page title and social preview never reveal the twist and never warn about a jumpscare.
- Nothing plays before Open Letter. The Open Letter tap turns sound on (39.1). Mute and Skip to Message are always reachable. Skip goes straight to the final card.
- The envelope (one per occasion), title and link preview image look identical for the Wish and Dread cards of an occasion. The Recipient never picks the mood.
- The final card is untimed and has exactly one action: "Make your own card" for Wish, "Prank someone else" for Dread.
- Anonymous cards never show the sender name in the email or the recipient view.
- Timed playback (greeting + transition + jumpscare) is at most 30 s, enforced on the server from verified durations.
- Cards expire exactly 7 days after publishing. Expired page text: "This surprise has expired", with no call to action.
- The scare and the unmasking stay stylized: no strobes (at most 3 flashes per second). Stylized blood is fine; no open wounds, organs or dismemberment (39.3). The spider pull always has a click and keyboard alternative.
- No accounts, no admin dashboard. The judge demo (`/demo`) is controlled only by `DEMO_ENABLED`.

Source of truth for requirements: #[[file:.kiro/specs/wish-and-dread/requirements.md]]
