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

**The site wears a costume.** `/` looks like an ordinary white card maker. One spider hangs in the corner, with a small note: "Pull me down, bro." Pull it down past the threshold (or click it, or press Enter) and the page unmasks: the friendly card maker turns to night, cobwebs spread, and "Create a card" becomes "Plan the scare".

**Two moods, one wooden box.** Every card arrives as a carved wooden box on a dark table lit by two candles, with the card lying on its lid ("For Jordan", the opening text, "From Riley"). There is one box per occasion: dark walnut for Christmas, black ebony with pumpkins for Halloween, light oak with a laurel wreath for Congrats. The Wish box and the Dread box look identical, and so do the title and the link preview. The recipient never picks the mood.

**Wish: a fake scare with a sweet ending.** The recipient opens the gift, hears one cheerful sound, then a countdown of 3, 2, 1 runs over the open box while the room gets darker, as if something were coming. After two seconds of dark there is one boom, and a handwritten letter with the sender's message jumps out into the light. There are no horror images, only the build-up. The one button is "Make your own card".

**Dread: the demon lies.** The recipient opens the box, but the lid jolts and stays shut, a lock clicks and the room turns gloomy. The box needs a key. A spirit board appears with the sender's clue and two hints on the wall: "Do not trust the devil" and "The opposite of a lie is the truth". The planchette then moves by itself and spells the secret word **backwards**. Typing what the demon spelled is the trap:

| Recipient does | What happens |
|---|---|
| Follows the demon on the board | The screen shakes, a head stares for a moment, a false calm, then a severed hand bursts out of the box |
| Enters the wrong key | Darkness, one second of silence, the lid bursts, the hand crawls at the camera and slams the screen. "Wrong, Jordan." with the Ghost_Text and one button: Try again |
| Works out the lie and enters the true word | The box opens, a handwritten letter with the real message covers it for a few seconds, then the head is suddenly there and the hand follows anyway. "Did you really think it would be that easy?" and one link: Prank someone else |

The demon spells again on every retry, and each hand is faster. The sender picks the secret word, or leaves it blank to use their name.

**Your own sweet words come back wrong.** In a Dread card the opening text has a dark twin, the Ghost_Text, built by fixed rules from the words, the occasion and the name. "Merry Christmas, Jordan!" comes back as "Buried Christmas, Jordan! He knows where you sleep." It appears only inside Dread playback and in the Dread Creator.

**The creator is haunted too.** The Dread Creator has a spider cursor, ink that bleeds from the field you type in, small creatures that drop from each typed letter, a Ghost_Text line under your opening text, and errors in a spooky voice that still say what to fix. You publish by **holding to seal**: a ring fills from wax to blood red. A second click or the keyboard also works.

**The judges' letter.** `/demo` is a Halloween Dread card addressed to the Kiroween judges from the Wish & Dread team. The secret word is KIRO, so the demon spells ORIK.

Sharing is a private link or a short invitation email that keeps the twist hidden ("You have a surprise from Riley", or "You have a mystery letter" when anonymous). Cards expire after 7 days. No accounts.

## Design

- **Real materials, candle light.** The box is rendered in 3D with three.js, with a photo-based 2D fallback when WebGL is not available. Textures and photos are real photographs or CC0 scans, never AI-generated, and each source is credited in `docs/ATTRIBUTIONS.md`. Fire, blood, the board and the hand are drawn in code on top.
- **Horror from timing.** The trap works because the recipient does the work: they read the hints, believe the demon, and type the wrong word. Blood and a severed hand are allowed, but the build-up carries the scare.
- **Typefaces with jobs.** Playfair Display and Dancing Script for Wish, Nosifer and Creepster for Dread, and Atkinson Hyperlegible for every control, error and email.

## Safety

- **No strobes.** At most 3 flashes in any second, in the scare, the countdown and the unmasking.
- **Measured audio caps.** Every clip and sound stays within a true peak of -1.5 dBTP and a short-term loudness of -14 LUFS, measured with EBU R128. If an uploaded clip cannot be verified, it plays silently. Our deliberately loud test file goes from +2.0 dBTP / -5 LUFS to -7.5 dBTP / -14.1 LUFS.
- **Nothing plays before the first touch.** Sound turns on when the recipient touches the card on the table. The Dread flow has no Skip, by design, because the trap is the point. Mute stays reachable except during the hand's final leap, and the sender can preview the whole flow before sending.
- **Reduced motion.** The lid swing, the planchette travel, the crawl, the leap and the shake become opacity changes, and the spider stops swaying.
- **Keyboard alternatives.** The spider, opening the box, the key dialog and the spirit board all work with a click and with the keyboard. The key dialog traps focus and returns it. Hold to seal never requires holding: a second click, Enter or Space also publishes.

## How we built it

- **Next.js 16 + TypeScript** on Vercel Hobby, **Supabase** Postgres and private Storage through Drizzle, and **PGlite** so local development needs no accounts.
- **One player everywhere.** The creator preview, the recipient view and the judge demo use the same pure state machine (`components/player/player-machine.ts`), so what you preview is what they get.
- **three.js scene.** The box, the candles, the board, the head and the hand share one scene. The room light is a single variable, so the Dread flow darkens the whole table in one move.
- **One duration rule.** Timed playback is capped at 30 s on the server from verified durations. It does not count the time the recipient takes to act.
- **Direct-to-storage uploads.** The browser uploads to a signed URL. A server function then checks the real bytes with **FFmpeg**: container, codecs, a full decode pass, duration and loudness.
- **Ghost_Text without AI.** `ghostTwin` is a pure, deterministic function: word swaps per occasion plus one closing line.
- **Privacy.** 128-bit opaque links, no names in URLs or logs, salted hashes instead of addresses, and expiry checked on every request. The secret word and clue never appear in a URL, the closed box, the email or the link preview.

## How Kiro helped

- **Spec-driven changes.** Every product change went into the spec before the code. The spec grew from 28 requirements to more than 50. Requirement 29 (a backdrop video) was built, then retired. Requirements 30 to 34 added the moods and the spider, 35 to 40 the occasion themes and animated cards, and 41 to 44 the rituals, the Ghost_Text, the haunted creator and the judges' letter, and later ones the wooden box, the spirit board and the hand scare. Changed criteria are marked in tables, so old tasks keep their IDs.
- **Steering** keeps the product rules (no twist before the first touch, 30 s budget, 7-day expiry, a box identical in both moods) and the stack conventions in every session. File-scoped steering covers the media pipeline and the player.
- **Agent Skills.** `wish-dread-media-qa` and `wish-dread-release-check` turn our QA and release routines into one slash command each.
- **Two custom agents.** `qa-release-reviewer` is read-only with an allow-listed shell. Its first review found 8 should-fix issues, all applied. `ui-costume-reviewer` takes screenshots of the running app with `npm run review:tour`, reads them back as images, and scores the interface against the Costume Contest goal. Its findings became our fourth wave of fixes.
- **A hook** re-runs `npm run check:templates` when the template manifest or a bundled clip is saved.
- **A lead agent plus parallel workers.** For the rituals sprint one lead agent planned, reviewed and committed, and 3 to 6 worker agents ran in parallel waves. Each file had one owner per wave, and every worker read one shared contract file (`.kiro/specs/wish-and-dread/rituals-contract.md`) with the signatures, the test contract, the image policy and a hard time budget.

Details and evidence: `docs/KIRO_USAGE.md`.

## Challenges

- Making the Wish and Dread boxes identical before the first touch, so the trap gives nothing away.
- Making a lying demon fair: the hints must be enough to work out the trick without spoiling it.
- Keeping a 3D scene, a loud scare and sound fast and safe on a phone, with caps on flashes and loudness.
- Fitting FFmpeg, loudness measurement and 25 MB uploads inside free-tier serverless limits.

## What we're proud of

- The spider pull.
- A demon that tells you the answer backwards.
- Seeing your own words come back wrong.
- It runs with zero credentials: `npm install && npm run dev`.

## What's next

- More occasions and boxes.
- Localization.
