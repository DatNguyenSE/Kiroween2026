---
inclusion: fileMatch
fileMatchPattern: ["lib/media/**", "lib/uploads/**", "scripts/**", "templates/**", "public/templates/**"]
---

# Media pipeline rules

- `lib/media/process.ts#processClip` is the only path from a raw file to playable media. Uploads, `scripts/process-media.ts`, template generation and `check:templates` all use it.
- Identify files from their bytes (ffprobe), never from the extension or the declared MIME type.
- Limits (from `lib/config.ts`, `AUDIO`): true peak ≤ −1.5 dBTP for every clip, short-term max ≤ −14 LUFS for every clip, momentary max ≤ −10 LUFS for the jumpscare. The player also attenuates the jumpscare to the greeting's integrated loudness (`lib/audio-rules.ts`).
- Always re-measure after processing. If a value cannot be measured or still breaks a limit after the retries, remove the audio and set `audioSilent`. Never serve an unverified track.
- An asset becomes `safe` in one database update together with all its measurements. On unexpected failure, put it back to `uploading` so the client can retry.
- After editing `templates/manifest.json` or a bundled clip, run `npm run check:templates` (the project hook does this on save).
