---
inclusion: always
---

# Product: Wish & Dread

Tagline: "A little wish. A little terror." Kiroween 2026, Costume Contest category.

An accountless web app that turns any celebration (birthday, anniversary, graduation, ceremony, job offer, Halloween, custom) into a short personalized horror greeting:

Sealed letter → Open Letter → greeting clip with personal text → mood change and jumpscare → sincere final card with "Prank someone else".

## Rules that must not regress

- English everywhere: UI, errors, email, docs.
- The sealed letter, email, page title and social preview never reveal the twist and never warn about a jumpscare.
- Nothing plays before Open Letter. Sound starts off. Sound On, Mute and Skip to Message are always reachable. Skip goes straight to the final card.
- The final card is untimed and has exactly one action, "Prank someone else", linking to `/create`.
- Anonymous cards never show the sender name in the email or the recipient view.
- Timed playback (greeting + transition + jumpscare) is at most 30 s, enforced on the server from verified durations.
- Cards expire exactly 7 days after publishing. Expired page text: "This surprise has expired", with no call to action.
- The scare stays moderate and stylized: no strobes, no gore.
- No accounts, no admin dashboard. The judge demo (`/demo`) is controlled only by `DEMO_ENABLED`.

Source of truth for requirements: #[[file:.kiro/specs/wish-and-dread/requirements.md]]
