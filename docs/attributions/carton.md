# Carton box scene pictures

Built by `scripts/prepare-carton.ts` into `public/photo/carton/`. The sources are photos made by the Wish & Dread team, kept locally in `.local-shots/user-ref/` (ignored by Git).

| Output file | What it shows | Author | Source | License |
|---|---|---|---|---|
| `table.webp`, `table-wide.webp` | Dark room with a pale tablecloth table lit from above (2x upscale with grain; the wide plate has blur-extended dark walls) | Made by the Wish & Dread team | `.local-shots/user-ref/table.jpg` | Same as the repository (MIT), original team work |
| `box-closed.webp` | Closed cardboard carton, graded to the room light, contact shadow | Made by the Wish & Dread team | `.local-shots/user-ref/box-closed.jpg` | Same as the repository (MIT), original team work |
| `box-open.webp`, `box-open-body.webp`, `box-open-front.webp`, `flap-left.webp`, `flap-right.webp` | Open carton (white background keyed out), and its body, front wall and side flaps as separate layers | Made by the Wish & Dread team | `.local-shots/user-ref/box-open.jpg` | Same as the repository (MIT), original team work |
| `head.webp`, `fingers.webp` | A man's head and fingers, split from the box photo for the rise from behind the front wall | Made by the Wish & Dread team | `.local-shots/user-ref/box-head.jpg` | Same as the repository (MIT), original team work |

Not yet sourced: the Christmas pine garland (`garland-closed.webp`, `garland-open.webp`). On 2026-12-03 the Carton agent found two Pexels candidates (photo 6102038, "green coniferous twigs on white background", and 6102552, "coniferous tree branch on white table"), but the download was blocked in that session, so neither was used or license-checked. To add it: download one, confirm the Pexels License on its page, cut it out to `.local-shots/photo-src/garland.png`, run `npx tsx scripts/prepare-carton.ts`, set `HAS_GARLAND = true` in `components/player/carton/CartonScene.tsx`, and add its row here with the photographer, page URL and license.

| `public/photo/carton/table-wide.webp` | The same dark room and table, widened for wide screens (made from `table.jpg` with an AI image tool by the team; the generator's corner mark painted out by `scripts/prepare-carton.ts`) | Made by the Wish & Dread team (AI-assisted image) | Team asset, used with permission |
| `public/photo/carton/table-{christmas,halloween}.webp`, `table-wide-{christmas,halloween}.webp` | The same room and table dressed for each theme (Christmas: bunting, stockings, Santa and snowman stickers; Halloween: "Happy Halloween" bunting and bats), made from `table-wide.png` with an AI image tool by the team; centred crops by `scripts/prepare-carton.ts rooms` from `.local-shots/user-ref/room-{christmas,halloween}.png` | Made by the Wish & Dread team (AI-assisted image) | Team asset, used with permission |
