# Bundled template clips

Wish & Dread ships one built-in pair that every occasion can reuse. The creator offers it for both slots, and the judge demo uses it.

| What | Where |
|---|---|
| Manifest (source of truth) | [`templates/manifest.json`](../templates/manifest.json) |
| Only code that reads it | [`lib/templates.ts`](../lib/templates.ts) |
| Clip files (served from `/templates/...`) | `public/templates/greeting-default.mp4`, `public/templates/scare-default.mp4` |
| Generator | [`scripts/generate-template-clips.ts`](../scripts/generate-template-clips.ts) |
| Check | [`scripts/check-templates.ts`](../scripts/check-templates.ts) → [`lib/templates-check.ts`](../lib/templates-check.ts) |

Template changes take effect on the next build. There is no admin dashboard.

## Accepted formats and limits

These apply to template clips and uploads. Values come from [`lib/config.ts`](../lib/config.ts).

| Rule | Value |
|---|---|
| Upload formats | MP4 (H.264 video, AAC audio) or WebM (VP8/VP9 video, Opus/Vorbis audio), identified from the file bytes |
| Playback format | Always MP4 H.264 + AAC. H.264 video is copied as is. WebM video is re-encoded once so Safari and iOS can play it |
| Size | 25 MB per clip |
| Timed duration | Greeting + transition + jumpscare ≤ 30 s. The transition is overlaid on the greeting's last 1.2 s, so it adds 0 s |
| True peak (every clip) | ≤ −1.5 dBTP |
| Short-term loudness, 3 s window (every clip) | ≤ −14 LUFS |
| Momentary loudness, 400 ms window (jumpscare) | ≤ −10 LUFS. This catches a brief spike that a 3 s window averages away |
| Pair rule (applied in the shared player) | Jumpscare integrated loudness ≤ greeting integrated loudness + 0 LU. The player only attenuates (gain ≤ 0 dB) |
| Fallback | If loudness cannot be measured, or the limits still fail after 4 passes, the audio is removed and the clip plays silently |

These are digital signal limits. How loud it sounds at the ear depends on the device and its volume.

### How the limits are enforced

1. ffprobe reads the container and codecs. A full decode pass (`ffmpeg -xerror -f null`) rejects damaged files.
2. `ebur128=peak=true` measures integrated loudness, true peak, short-term max and momentary max. Clips shorter than 3 s are padded with silence for the measurement.
3. One gain covers every limit with a 0.5 dB margin. An `alimiter` set 1 dB under the cap catches residual peaks.
4. The output is measured again. Any remaining excess triggers another pass. After 4 passes, the audio is removed.
5. At publish time the server computes the pair gain ([`lib/audio-rules.ts`](../lib/audio-rules.ts)). The player applies it with a Web Audio GainNode. If Web Audio is unavailable and attenuation is needed, the jumpscare plays muted. Preview, recipient view and demo all use the same player, so they behave the same.

### Measured result for the deliberately loud fixture

`npm run check:loud` on `fixtures/loud-scare.mp4` (a 0 dBFS square-wave spike with noise), measured 2026-11-28 ([evidence](evidence/loud-fixture.json)):

| | Integrated | True peak | Short-term max | Momentary max |
|---|---|---|---|---|
| Before | −5.0 LUFS | +2.0 dBTP | −5.5 LUFS | −4.5 LUFS |
| After processing (−9.0 dB, 1 pass) | −14.1 LUFS | −7.5 dBTP | −14.6 LUFS | −13.6 LUFS |
| Paired with the built-in greeting (−19.9 LUFS) | the player adds a further −5.8 dB, to about −19.9 LUFS | | | |

## Replace the clips

1. **Option A: edit the generator.** Change the drawing or synth code in `scripts/generate-template-clips.ts`, then run:
   ```
   npm run templates:generate
   ```
   This renders both clips, runs them through the media pipeline, and rewrites the measured fields in the manifest.
2. **Option B: use your own files.** Use only footage and audio you own or that is licensed for redistribution.
   ```
   npm run process:media -- my-greeting.mp4 public/templates/greeting-default.mp4 greeting
   npm run process:media -- my-scare.mp4 public/templates/scare-default.mp4 scare
   ```
   Copy `probe.durationMs`, `hasAudio` and the `after` values from the printed JSON into the matching manifest entry. Keep `file` under `public/` and `src` equal to the path after `public`.
3. Check:
   ```
   npm run check:templates
   ```
   A failure names the entry, for example `FAIL classic.greeting: durationMs is 9010 but the file is 12000 ms. Update the manifest.` In Kiro, the `template-manifest-check` hook runs this automatically when you save `templates/manifest.json` or a clip in `public/templates/`.
4. Update [`ATTRIBUTIONS.md`](ATTRIBUTIONS.md) with the new author and license.
5. Keep the scare moderate: stylized imagery, no strobing (more than 3 flashes per second), no graphic gore.

## Backdrop video

The home page, creator and demo sit on one team-recorded video, `public/backdrop/intro.mp4`. It is not a template clip: nothing in a card uses it, and `/c/[token]` never shows it. Limits and paths are in `BACKDROP` in [`lib/config.ts`](../lib/config.ts).

| Step | What happens |
|---|---|
| Explore on `/` | Plays from 0 s and pauses at the first frame at or after 2.15 s (`introEndSeconds`) |
| Held frame | The paused video is the page backdrop. Direct visits seek to 2.17 s (`heldSeekSeconds`), the same frame |
| Seal & publish succeeds | The rest plays and stops on the last frame. The share section appears after it, or at once on Skip, error or after 9 s |

To replace or re-export it:

```
npm run backdrop:generate -- "path\to\your-video.mp4"
```

The script re-encodes to 720p H.264 + AAC with keyframes at 0 s and 2.15 s, runs the clip through the same audio pipeline as every other clip (true peak at most −1.5 dBTP, short-term at most −14 LUFS), estimates flashes per second from frame luma (limit 3), rewrites the three stills (`frame-start.webp`, `frame-held.webp`, `frame-end.webp`), and writes [`evidence/backdrop.json`](evidence/backdrop.json). It exits nonzero when a limit is broken. If you change `introEndSeconds`, run it again so `heldSeekSeconds` and the stills still match. Update [`ATTRIBUTIONS.md`](ATTRIBUTIONS.md) when the footage changes.
## Manifest fields

| Field | Meaning |
|---|---|
| `id` | Stable template id stored on cards (`classic`) |
| `label`, `license` | Shown in docs. The label is also shown in the creator |
| `greeting` / `scare`.`file` | Repository path to the clip |
| `src` | Public URL (`/templates/...`) |
| `durationMs` | Must match the file within 100 ms. Used for the 30 s budget |
| `hasAudio` | Must match the file |
| `integratedLufs` | Must match within 0.6 LU. Used by the pair rule |
| `truePeakDbtp`, `shortTermMaxLufs`, `momentaryMaxLufs` | Recorded for reference. The check re-measures the file |
