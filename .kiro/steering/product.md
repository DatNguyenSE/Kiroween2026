---
inclusion: always
---

# Product: Wish & Dread

Tagline: "A little wish. A little terror." Kiroween 2026, Costume Contest category.

An accountless web app that turns a celebration (Christmas, Halloween, Congrats, or "Something else", which uses the Congrats theme) into a short personalized horror greeting.

The site wears a costume: `/` looks like an ordinary white card maker, with one spider hanging in a corner. The Sender picks a mood (Requirements 30 to 34):

- **Wish** ("Create a card"): envelope → Open Letter → greeting with personal text → Ritual → a warm reward → final card with "Make your own card" (links to `/`). No horror anywhere.
- **Dread** (pull the spider, or click or press Enter on it): the site unmasks into its horror look, then envelope → Open Letter → greeting → Ritual → a fake-out → a second control → the scare starts inside that second gesture → final card with "Prank someone else" (links to the Dread creator).
- The Ritual is one small gesture per occasion (Requirement 41): Christmas, unwrap a gift; Halloween, knock on a door 3 times; Congrats and Something else, pull a party popper.
- Each occasion has one Wish and one Dread Template (Requirements 35 to 40). Christmas and Halloween are animated cards in both moods: a letter drawn in the browser. In Dread, after the Ritual, a jumpscare lunges, its words bleed into the Ghost_Text, the paper burns black, and a dark letter shows the Ghost_Text. Congrats is a video pair in both moods: the card flies out of the envelope and the video plays inside it.
- The Ghost_Text is a rule-based dark twin of the opening text (Requirement 42). The Dread creator wears its own costume, including hold to seal (Requirement 43). `/demo` is a Christmas Dread letter to the judges (Requirement 44).

## Rules that must not regress

- English everywhere: UI, errors, email, docs.
- The sealed letter, email, page title and social preview never reveal the twist and never warn about a jumpscare.
- Nothing plays before Open Letter. The Open Letter tap turns sound on (39.1). Mute and Skip to Message are always reachable. Skip goes straight to the final card.
- The envelope (one per occasion), title and link preview image look identical for the Wish and Dread cards of an occasion. The Recipient never picks the mood.
- The final card is untimed and has exactly one action: "Make your own card" for Wish, "Prank someone else" for Dread.
- Anonymous cards never show the sender name in the email or the recipient view.
- Timed playback is at most 30 s, enforced on the server from verified durations. It counts the greeting, the fixed ritual time (Wish reward or Dread fake-out) and the scare. The time the Recipient takes to act is not counted.
- The ritual screen is identical for Wish and Dread until the first gesture.
- Ghost_Text never appears before Open Letter or outside Dread playback and the Dread Creator.
- Every ritual gesture has a click and keyboard alternative. Mute and Skip to Message stay visible during the Ritual.
- Cards expire exactly 7 days after publishing. Expired page text: "This surprise has expired", with no call to action.
- The scare and the unmasking stay stylized: no strobes (at most 3 flashes per second). Stylized blood is fine; no open wounds, organs or dismemberment (39.3). The spider pull always has a click and keyboard alternative.
- No accounts, no admin dashboard. The judge demo (`/demo`) is controlled only by `DEMO_ENABLED`.

Source of truth for requirements: #[[file:.kiro/specs/wish-and-dread/requirements.md]]
