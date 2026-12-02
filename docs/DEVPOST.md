# Devpost submission draft: Wish & Dread

> Ready to paste. Replace every `[TODO …]` before submitting. Submitting needs the team's authorization.

| Field | Value |
|---|---|
| Project name | Wish & Dread |
| Tagline | A little wish. A little terror. |
| Category | Costume Contest |
| Live app | [TODO: live app URL, e.g. https://<project>.vercel.app] |
| Judge demo | [TODO: live app URL]/demo |
| Public GitHub repo | [TODO: confirm public visibility] https://github.com/DatNguyenSE/Kiroween2026 |
| Demo video (YouTube, public, < 3 min) | [TODO: YouTube URL] |
| Built with | Kiro, Next.js, React, TypeScript, Supabase, Drizzle, PGlite, FFmpeg, sharp, Brevo, Vercel, Playwright, Vitest |

## Inspiration

Greeting cards are sweet and forgettable. Pranks are memorable and sometimes mean. We wanted a card a friend can make in a minute that gets a real scream and then a real smile. For the Costume Contest we asked a second question: what if the website itself wore a costume?

## What it does

**The site wears a costume.** `/` looks like an ordinary white card maker. One spider hangs in the corner, with a small note: "psst… don't pull the spider". Pull it down past the threshold (or click it, or press Enter) and the page unmasks: the friendly card maker turns to night, cobwebs spread, and "Create a card" becomes "Plan the scare".

**Two moods, one envelope.** A Wish card is a sincere greeting. A Dread card is the same greeting with a trap inside. The recipient gets the same envelope, the same title and the same link preview either way, and never picks the mood. There are three occasions, Christmas, Halloween and Congrats, plus "Something else", which uses the Congrats look.

**Every card ends in a ritual the recipient performs.** After the greeting, the recipient does one small thing:

| Occasion | Ritual | Wish: the gift | Dread: the trap |
|---|---|---|---|
| Christmas | Unwrap the gift (drag to tear the paper, or tap) | Golden light from the open box | The lid opens on darkness. "Look inside" |
| Halloween | Knock on the door 3 times | A little ghost with a candy pail: "Trick or treat!" | The door creaks open on an empty hallway. "Close the door" |
| Congrats | Pull the party popper string | Confetti | The popper fizzles, "pfft", one streamer droops. "Pull it again" |

Until the first gesture the ritual screen is identical in both moods. In Dread, the first try is a fake-out, and the scare starts on the second try, inside that same click. The recipient sets off their own scare.

**Your own sweet words come back wrong.** In a Dread card the opening text has a dark twin, the Ghost_Text, built by fixed rules from the words, the occasion and the name. "Merry Christmas, Jordan!" comes back as "Buried Christmas, Jordan! He knows where you sleep." On the Christmas and Halloween letters, the words bleed into the Ghost_Text, the jumpscare lunges, the paper burns black, and a dark letter shows the Ghost_Text in blood. In the Congrats video it appears in blood red over the scare. Then the room goes quiet and the final card shows the message the sender really meant, with one button: **Prank someone else** (Dread) or **Make your own card** (Wish).

**The creator is haunted too.** The Dread Creator has a spider cursor, ink that bleeds from the field you type in, a cracked-phone frame around the preview, small creatures that drop from each typed letter, a Ghost_Text line under your opening text, and errors in a spooky voice that still say what to fix. You publish by **holding to seal**: a ring fills from wax to blood red. A second click or the keyboard also works.

**The judges' letter.** `/demo` is a Christmas Dread card addressed "For the Kiroween judges" from the Wish & Dread team, with the unwrap ritual, the fake-out and the full scare.

Sharing is a private link or a short invitation email that keeps the twist hidden ("You have a surprise from Riley", or "You have a mystery letter" when anonymous). Cards expire after 7 days. No accounts.

## Design

- **Real photography, one night world.** The ritual scenes, the card letters, the scares and the landing banners are real photographs from Pexels and Wikimedia Commons, cropped and color graded by our own `sharp` scripts. Each Dread picture is the same photo as its Wish twin, graded to deep navy night with one red accent, so the two moods share one composition. Motion, light, embers and blood are drawn in code over the photos. The Congrats clips are real footage, cropped, trimmed and graded. Every source is credited in `docs/ATTRIBUTIONS.md`.
- **Horror from timing.** The scare is stylized: a Santa statue lit from below, a carved jack-o'-lantern, a blank mask in the dark. Stylized blood (drips, writing in blood) is allowed. No open wounds, organs or dismemberment.
- **Typefaces with jobs.** Playfair Display and Dancing Script for Wish, Nosifer and Creepster for Dread, and Atkinson Hyperlegible for every control, error and email.

## Safety

- **No strobes.** At most 3 flashes in any second, in the scares, the rituals and the unmasking.
- **Measured audio caps.** Every clip and sound is measured with EBU R128: true peak at most −1.5 dBTP, short-term loudness at most −14 LUFS, and momentary at most −10 LUFS on the scare. The player also matches the scare to the greeting's loudness. If a clip cannot be verified, it plays silently. Our deliberately loud test file goes from +2.0 dBTP / −5 LUFS to −7.5 dBTP / −14.1 LUFS.
- **Nothing plays before Open Letter.** Sound turns on with that tap, and **Mute** and **Skip to Message** stay visible for the whole card, including during the ritual. Skip goes straight to the final message.
- **Reduced motion.** The rituals keep their steps with opacity-only changes, the burn and the lunge become fades and a still image, and the spider stops swaying.
- **Keyboard alternatives.** Every drag (the spider, the gift paper, the popper string, the text on the video) also works with a click and with the keyboard. Hold to seal never requires holding: a second click after "Keep holding to seal" publishes, and so do Enter and Space.

## How we built it

- **Next.js 16 + TypeScript** on Vercel Hobby, **Supabase** Postgres and private Storage through Drizzle, and **PGlite** so local development needs no accounts.
- **One player everywhere.** The creator preview, the recipient view and the judge demo use the same pure state machine (`components/player/player-machine.ts`), so what you preview is what they get. The ritual is one more scene in that machine.
- **One duration rule.** Timed playback is capped at 30 s on the server. It counts the greeting, the fixed ritual time and the scare, but not the time the recipient takes to act. The server, the creator's meter and the manifest check share one helper.
- **Direct-to-storage uploads.** The browser uploads to a signed URL. A server function then checks the real bytes with **FFmpeg**: container, codecs, a full decode pass and duration.
- **Ghost_Text without AI.** `ghostTwin` is a pure, deterministic function: word swaps per occasion plus one closing line. It is shown only during Dread playback and in the Dread Creator, never in the envelope, email, title or link preview.
- **Privacy.** 128-bit opaque links, no names in URLs or logs, salted hashes instead of addresses, and expiry checked on every request.

## How Kiro helped

- **Spec-driven changes.** Every product change went into the spec before the code. The spec grew from 28 requirements to 44. Requirement 29 (a backdrop video) was built, then retired. Requirements 30 to 34 added the moods and the spider, 35 to 40 the occasion themes and animated cards, and 41 to 44 the rituals, the Ghost_Text, the haunted creator and the judges' letter. Changed criteria are marked in tables, so old tasks keep their IDs.
- **Steering** keeps the product rules (no twist before Open Letter, 30 s budget, 7-day expiry, ritual screen identical in both moods) and the stack conventions in every session. File-scoped steering covers the media pipeline and the player.
- **Agent Skills.** `wish-dread-media-qa` and `wish-dread-release-check` turn our QA and release routines into one slash command each.
- **Two custom agents.** `qa-release-reviewer` is read-only with an allow-listed shell. Its first review found 8 should-fix issues, all applied. `ui-costume-reviewer` takes screenshots of the running app with `npm run review:tour`, reads them back as images, and scores the interface against the Costume Contest goal. Its findings became our fourth wave of fixes.
- **A hook** re-runs `npm run check:templates` when the template manifest or a bundled clip is saved.
- **A lead agent plus parallel workers.** For the rituals sprint one lead agent planned, reviewed and committed, and 3 to 6 worker agents ran in parallel waves. Each file had one owner per wave, and every worker read one shared contract file (`.kiro/specs/wish-and-dread/rituals-contract.md`) with the signatures, the test contract, the image policy and a hard time budget.

Details and evidence: `docs/KIRO_USAGE.md`.

## Challenges

- Starting the scare with sound on iOS: the scare has to begin inside the recipient's own tap, which is why the second ritual gesture is the trigger.
- Keeping the ritual screen identical in both moods, so the trap gives nothing away.
- Grading photos from different photographers into one world.
- Fitting FFmpeg, loudness measurement and 25 MB uploads inside free-tier serverless limits.

## What we're proud of

- The spider pull.
- The second knock on the door.
- Seeing your own words come back wrong.
- It runs with zero credentials: `npm install && npm run dev`.

## What's next

- More occasions and rituals.
- Localization.
