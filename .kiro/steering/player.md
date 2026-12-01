---
inclusion: fileMatch
fileMatchPattern: ["components/player/**", "components/creator/**", "lib/layout.ts"]
---

# Player and editor rules

- `components/player/Player.tsx` is used by the preview, the recipient view and the judge demo. Do not fork it. Preview-only differences go through the `mode` prop.
- Scene logic lives in the pure reducer `player-machine.ts`; keep it DOM-free and covered by `tests/player-machine.test.ts`.
- Text positions are fractions of the visible video frame (`lib/layout.ts#videoFrameRect`, which excludes letterbox bars). Font size is a fraction of frame height. Every drag, keyboard nudge and slider change passes through `clampCenter`.
- Keep controls at least 44 px tall, keyboard reachable, with visible focus. No horizontal scroll at 360 px.
- Respect `prefers-reduced-motion`: drips and text transitions become static.
- iOS: call `play()` inside the Open Letter tap and unlock the second clip in the same tap.
- The Ritual renders inside the stage; Mute and Skip stay visible.
- iOS: start the scare video synchronously inside the second ritual gesture; a drag completes on pointerup, never on pointermove.
