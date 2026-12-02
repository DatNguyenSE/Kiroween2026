# Templates

Wish & Dread ships six Templates: one Wish and one Dread for each occasion. "Something else" uses the Congrats Templates.

| Occasion | Wish | Dread | Ritual |
|---|---|---|---|
| Christmas | Animated card `christmas-wish` (letter 6 s) | Animated card `christmas-dread` (letter 6 s, scare 6 s) | Unwrap the gift |
| Halloween | Animated card `halloween-wish` (letter 6 s) | Animated card `halloween-dread` (letter 6 s, scare 6 s) | Knock 3 times |
| Congrats | Video `congrats-wish`: "Sparkler toast" (7.0 s) | Video `congrats-dread`: "Sparkler toast" then "The mask in the dark" (4.0 s) | Pull the popper |

| What | Where |
|---|---|
| Manifest (source of truth) | [`templates/manifest.json`](../templates/manifest.json) (version 3) |
| Only code that reads it | [`lib/templates.ts`](../lib/templates.ts) |
| Video clips (served from `/templates/...`) | `public/templates/congrats-greeting.mp4`, `public/templates/congrats-scare.mp4` |
| Animated cards | Drawn in the browser by [`components/player/AnimatedCard.tsx`](../components/player/AnimatedCard.tsx) over the photos in `public/photo/christmas/` and `public/photo/halloween/` |
| Rituals | [`components/player/rituals/`](../components/player/rituals/), chosen by `ritualFor(theme)` in [`lib/rituals.ts`](../lib/rituals.ts) |
| Timed_Duration | [`lib/cards/duration.ts`](../lib/cards/duration.ts), shared by the server, the Creator meter and the check |
| Check | [`scripts/check-templates.ts`](../scripts/check-templates.ts) → [`lib/templates-check.ts`](../lib/templates-check.ts) |

Template changes take effect on the next build. There is no admin dashboard.

## Timed duration

Capped at 30 s (`LIMITS.maxTimedDurationMs` in [`lib/config.ts`](../lib/config.ts)). The time the recipient takes to perform the ritual is not counted, because nothing plays while it waits.

| Mood | Formula | Christmas, Halloween | Congrats |
|---|---|---|---|
| Wish | greeting + `RITUAL.rewardMs` (2.5 s) | 6.0 + 2.5 = 8.5 s | 7.0 + 2.5 = 9.5 s |
| Dread | greeting + `RITUAL.fakeoutMs` (1.5 s) + scare | 6.0 + 1.5 + 6.0 = 13.5 s | 7.0 + 1.5 + 4.0 = 12.5 s |

For a video scare, `LIMITS.transitionAddedMs` (0 ms) is added to the Scare_Clip. For an animated card, the scare is `card.transitionMs`: the jumpscare, the bleed into the Ghost_Text, the burn and the dark letter together.

## Accepted formats and limits

These apply to template clips and uploads. Values come from [`lib/config.ts`](../lib/config.ts).

| Rule | Value |
|---|---|
| Upload formats | MP4 (H.264 video, AAC audio) or WebM (VP9 or AV1 video, Opus audio), identified from the file bytes |
| Playback format | Always MP4 H.264 + AAC. H.264 video is copied as is. WebM video is re-encoded once so Safari and iOS can play it |
| Size | 25 MB per clip |
| True peak (every clip) | ≤ −1.5 dBTP |
| Short-term loudness, 3 s window (every clip) | ≤ −14 LUFS |
| Momentary loudness, 400 ms window (scare) | ≤ −10 LUFS. This catches a brief spike that a 3 s window averages away |
| Pair rule (applied in the shared player) | Scare integrated loudness ≤ greeting integrated loudness + 0 LU. The player only attenuates (gain ≤ 0 dB) |
| Fallback | If loudness cannot be measured, or the limits still fail after 4 passes, the audio is removed and the clip plays silently |
| Flashing | No more than 3 flashes in any second |

These are digital signal limits. How loud it sounds at the ear depends on the device and its volume.

### How the limits are enforced

1. ffprobe reads the container and codecs. A full decode pass (`ffmpeg -xerror -f null`) rejects damaged files.
2. `ebur128=peak=true` measures integrated loudness, true peak, short-term max and momentary max. Clips shorter than 3 s are padded with silence for the measurement.
3. One gain covers every limit with a 0.5 dB margin. An `alimiter` set 1 dB under the cap catches residual peaks.
4. The output is measured again. Any remaining excess triggers another pass. After 4 passes, the audio is removed.
5. At publish time the server computes the pair gain ([`lib/audio-rules.ts`](../lib/audio-rules.ts)). The player applies it with a Web Audio GainNode. If Web Audio is unavailable and attenuation is needed, the scare plays muted. Preview, recipient view and demo all use the same player.

The sound effects in `public/sfx/` (envelope, burn, sting and the six ritual sounds) are built by `npm run sfx:generate` and checked against the same true-peak and short-term limits. Each ritual sound is under 3 s.

### Measured result for the deliberately loud fixture

`npm run check:loud` on `fixtures/loud-scare.mp4` (a 0 dBFS square-wave spike with noise), measured 2026-11-28 ([evidence](evidence/loud-fixture.json)):

| | Integrated | True peak | Short-term max | Momentary max |
|---|---|---|---|---|
| Before | −5.0 LUFS | +2.0 dBTP | −5.5 LUFS | −4.5 LUFS |
| After processing (−9.0 dB, 1 pass) | −14.1 LUFS | −7.5 dBTP | −14.6 LUFS | −13.6 LUFS |

## Replace the Congrats clips

1. **Rebuild from the footage.** `scripts/build-congrats-clips.ts` downloads the two Pexels sources into `.local-shots/photo-src/congrats/` (ignored by Git) if they are missing, crops to 9:16, trims, grades, adds the original sound, runs both clips through `processClip`, and writes the measured values into the Congrats manifest entries:
   ```
   npm run templates:congrats
   ```
2. **Or use your own files.** Use only footage and audio you own or that is licensed for redistribution.
   ```
   npm run process:media -- my-greeting.mp4 public/templates/congrats-greeting.mp4 greeting
   npm run process:media -- my-scare.mp4 public/templates/congrats-scare.mp4 scare
   ```
   Copy `probe.durationMs`, `hasAudio` and the `after` values from the printed JSON into both Congrats entries (the greeting appears in `congrats-wish` and `congrats-dread`). Keep `file` under `public/` and `src` equal to the path after `public`.
3. Check:
   ```
   npm run check:templates
   ```
   A failure names the entry, for example `FAIL congrats-dread.greeting: durationMs is 7013 but the file is 9000 ms. Update the manifest.` In Kiro, the `template-manifest-check` hook runs this when you save `templates/manifest.json` or a clip in `public/templates/`.
4. Update [`ATTRIBUTIONS.md`](ATTRIBUTIONS.md) with the source, creator and license.
5. Keep the scare stylized: no strobing, no open wounds, organs or dismemberment.

## Replace the card photos

The animated cards, the rituals and the landing banners use real photos prepared by one script per topic. Each script reads the originals from `.local-shots/photo-src/` (ignored by Git), crops, resizes and grades them with `sharp`, and writes WebP files. Each Dread picture is the same photo as its Wish twin, graded for night.

| Topic | Script | Output | Sources and download names |
|---|---|---|---|
| Christmas letter, gift, box, scare | `npx tsx scripts/prepare-photos-christmas.ts` | `public/photo/christmas/` | [`attributions/christmas.md`](attributions/christmas.md) |
| Halloween door, hallway, ghost, letter, scare | `npx tsx scripts/prepare-photos-halloween.ts` | `public/photo/halloween/` | [`attributions/halloween.md`](attributions/halloween.md) |
| Landing banners | `npx tsx scripts/prepare-photos-landing.ts` | `public/photo/landing/` | [`attributions/landing.md`](attributions/landing.md) |

Use only photos whose license allows use, modification and redistribution (Unsplash, Pexels, Pixabay, or Wikimedia Commons under CC0, CC BY or CC BY-SA), and no AI-generated images. The full image policy is in [`rituals-contract.md`](../.kiro/specs/wish-and-dread/rituals-contract.md). Record every new photo in [`ATTRIBUTIONS.md`](ATTRIBUTIONS.md).

## Manifest fields

| Field | Meaning |
|---|---|
| `id` | Stable template id stored on cards, `<occasion>-<mood>` |
| `occasion`, `mood` | Exactly one Template per occasion and mood (the check fails otherwise) |
| `kind` | `card` (animated card, no video file) or `video` |
| `label`, `license` | Shown in docs. The label is also shown in the creator |
| `card.theme` | `christmas` or `halloween`; picks the art and the ritual |
| `card.durationMs` | The letter, 6000 ms |
| `card.transitionMs` | 0 for Wish; the scare, bleed, burn and dark letter for Dread (6000 ms) |
| `greeting` / `scare`.`file` | Repository path to the clip. A Wish video Template has no `scare`; a Dread one must have it |
| `src` | Public URL (`/templates/...`) |
| `durationMs` | Must match the file within 100 ms. Used for the 30 s budget |
| `hasAudio` | Must match the file |
| `integratedLufs` | Must match within 0.6 LU. Used by the pair rule |
| `truePeakDbtp`, `shortTermMaxLufs`, `momentaryMaxLufs` | Recorded for reference. The check re-measures the file |
