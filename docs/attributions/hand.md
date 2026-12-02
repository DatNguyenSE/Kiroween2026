# Hand_Scare assets

| Output file | What it is | Author | Source | License |
|---|---|---|---|---|
| `public/models/hand/right.glb` | Rigged right hand (WebXR "generic-hand" profile, 25 joints, 1,360 vertices, 94,004 bytes), used unmodified; the horror look is added in code | Amazon and the W3C Immersive Web contributors (`@webxr-input-profiles/assets` 1.0.20) | https://unpkg.com/@webxr-input-profiles/assets@1.0.20/dist/profiles/generic-hand/right.glb (npm package `@webxr-input-profiles/assets`, repository https://github.com/immersive-web/webxr-input-profiles) | MIT, Copyright (c) 2019 Amazon |

The SHA-256 of the committed file matches the unpkg file for version 1.0.20 (`291790C14F7F88A7F9BD35330C47392ED8E8D395AE6728F4BB7089F1BC1F2B96`, checked 2026-12-02).

Everything else in the scene is procedural code written for this project (MIT, this repository): the skin, veins, dirt and blood shader, the nails, stitches and stump geometry, the table, the envelope and the 2D fallback drawing (`components/player/hand/`). No textures, photos or sounds are bundled by the hand.

Libraries (npm, MIT): `three` 0.187.0, `@react-three/fiber` 9.8.2, `@react-three/drei` 10.7.9, `@react-three/postprocessing` 3.2.2, `postprocessing` 6.39.6.
