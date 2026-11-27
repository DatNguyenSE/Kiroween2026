# Demo video script (2:45)

One story: **Riley makes an anniversary letter for Jordan.** Record at 1280×800 (desktop) plus one phone capture. Every visual and sound is from the app's own original clips. If you add background music, use a track licensed for YouTube and note it in [ATTRIBUTIONS.md](ATTRIBUTIONS.md).

## Prepare (before recording, off camera)

- `npm run dev`, or use the live URL. Close other tabs and use 110% browser zoom.
- Pre-fill nothing. Type quickly, or paste the values below.
  - Recipient: `Jordan`. Occasion: Anniversary. Sender: `Riley`.
  - Opening text: `Happy anniversary, Jordan! Five years!`
  - Final message: `Five years of you. Sorry for the scare. I love you more every day.`
- Publish one card in advance, keep its link in a private window, and cut to it so there is no waiting.
- Open `.kiro/specs/wish-and-dread/tasks.md` and `.kiro/hooks/template-manifest-check.json` in Kiro.
- Phone: open the same link in mobile Safari or Chrome for one shot.

## Shot list

| Time | Screen | Voice-over (English) |
|---|---|---|
| 0:00–0:12 | Private window: sealed letter "For Jordan". Click **Open Letter**, then **Sound On**. Confetti, then the drips, the jumpscare, and the final card | "This is a letter Riley sent Jordan. It looks sweet. It is, mostly." |
| 0:12–0:20 | Hold on the final card, cursor on **Prank someone else** | "Wish & Dread: a little wish, a little terror. A personalized horror greeting for any celebration." |
| 0:20–0:50 | `/create`: type the name, pick Anniversary (defaults appear), edit both texts, type Riley | "You pick the occasion and write two things: the opening line, and what you really mean." |
| 0:50–1:15 | Clips: built-in pair. Then briefly choose **Upload my own** for the jumpscare and show the limits and **Ready · turned down 9.0 dB** (pre-recorded) | "Use the built-in clips, or upload your own. Every clip is checked and its sound measured. Anything too loud is turned down, and the whole thing stays under 30 seconds." |
| 1:15–1:35 | Style: drag the text, press the arrow keys, switch to Customize, change the font and color | "Drag your words onto the video with a mouse, a finger or the keyboard. It keeps its place on any screen." |
| 1:35–1:50 | **Preview jumpscare**, then close | "Previews use the exact same player as the real letter, and they never send anything." |
| 1:50–2:10 | **Seal & publish** → share panel. **Copy Link**, then type an email → **Send by Email** → result message. Cut to the inbox (or the labeled mock mailbox) showing "You have a surprise from Riley" | "Copy the link or email it. The email keeps the secret." |
| 2:10–2:20 | Phone capture: sealed letter, Open Letter, Skip to Message, final card | "It works on a phone, starts muted, and anyone can skip straight to the message." |
| 2:20–2:40 | Kiro: `tasks.md` with requirement IDs and checks, the steering folder, then the hook JSON and its output after saving `templates/manifest.json` | "We built it with Kiro: a spec with 28 requirements, steering, two Agent Skills, a QA agent, and hooks that re-check our clips on save." |
| 2:40–2:45 | Landing page with the tagline | "Wish & Dread. Prank someone you love." |

Say the Kiro features out loud: **specs, steering, Agent Skills, a custom agent, hooks**.

## Subtitles

Upload an English `.srt` made from the voice-over column. YouTube auto-captions miss "Wish & Dread". Keep each line to 2 lines of 42 characters or fewer.

## Checklist

- [ ] Under 3:00
- [ ] Product working within the first 12 seconds
- [ ] Kiro spec or hook visible on screen
- [ ] No third-party audio, or licensed and credited
- [ ] Uploaded as **Public** on YouTube (needs team authorization)
