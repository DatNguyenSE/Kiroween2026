# Landing page example banners: attributions

Built by `npx tsx scripts/prepare-photos-landing.ts` (Requirement 40). Each banner is a real photograph, cropped or extended to 2:1 (2000 × 1000) and color graded by the script so the set sits next to the painted hero (`public/mood/scene/garden-*.webp`):

- Wish: one grade for the whole set. Warm golden highlights, slightly deeper and warm shadows, a filmic S curve, saturation evened out per photo, and a gentle warm-brown vignette.
- Dread: the same composition graded to the night palette of `garden-dread.webp`. Deep navy, desaturated, vignette, low drawn fog, amber where there is a light source, and one red accent (the moon over the cabin, the balloon at the party).

Edits made by the script: the Halloween photo is mirrored left to right and its dark left edge is continued for 700 px; the Congrats photo is scaled down to the bottom right, and its plain wall and table tone are continued to the left and top so the words sit on open space. The edited files are adaptations. CC BY-SA sources keep that license for the derived pictures. The docs agent merges this table into `docs/ATTRIBUTIONS.md`.

Licenses: the Commons files were read from the Commons API (`prop=imageinfo`, `extmetadata.LicenseShortName` and `Artist`) on 2026-12-02. The Pexels photos were opened on their photo pages on 2026-12-02; each page names the photographer and links its license to https://www.pexels.com/license/ (free to use, modify and redistribute, no attribution required, given here anyway).

| Output file | What it shows | Photographer | Source page | License |
|---|---|---|---|---|
| `public/photo/landing/ex-christmas-wish.webp` | A log cabin in deep snow below a wooded mountain, with the windows lit and a string of warm lights drawn on the eave | Mænsard vokser | [Traditional norwegian wood cabin (hytte) in Rekdalsetra with snow, Rekdal, Vestnes, Norway 2017-12-29](https://commons.wikimedia.org/wiki/File:Traditional_norwegian_wood_cabin_(hytte)_in_Rekdalsetra_with_snow_-_Rekdal,_Vestnes,_Norway_2017-12-29.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `public/photo/landing/ex-christmas-dread.webp` | The same cabin at night: amber windows, low fog, and the moon below composited in blood red | Mænsard vokser | same as above | CC BY-SA 4.0 |
| (composited into `ex-christmas-dread.webp`) | The full Moon near perigee, tinted red | Sneeuwschaap | [2014-08-10, full Moon near perigee](https://commons.wikimedia.org/wiki/File:2014-08-10,_full_Moon_near_perigee.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `public/photo/landing/ex-halloween-wish.webp` | A porch at night: painted jack-o'-lanterns, fake cobwebs, a crate and a metal lantern by a red door, warm light (mirrored) | Sergey Platonov | [Jack O Lanterns on the Ground](https://www.pexels.com/photo/jack-o-lanterns-on-the-ground-10210525/) | [Pexels License](https://www.pexels.com/license/) |
| `public/photo/landing/ex-halloween-dread.webp` | The same porch in deep navy and fog, lit only by the lantern, the pumpkins a dim amber | Sergey Platonov | same as above | Pexels License |
| `public/photo/landing/ex-congrats-wish.webp` | Yellow, teal and pink balloons with a paper streamer on scattered confetti, warm cream wall | Ylanite Koppens | [Colorful Balloons with Confetti](https://www.pexels.com/photo/colorful-balloons-with-confetti-796606/) | [Pexels License](https://www.pexels.com/license/) |
| `public/photo/landing/ex-congrats-dread.webp` | The same balloons after the party: navy dark, the pink balloon turned blood red | Ylanite Koppens | same as above | Pexels License |

## Reproduce

1. Download the originals into `.local-shots/photo-src/` (ignored by Git) with these names:
   - `christmas-cabin.jpg`: the full-size Commons file (3648 × 2736)
   - `moon-perigee.jpg`: the full-size Commons file (1050 × 1050)
   - `pexels-10210525.jpg`: `https://images.pexels.com/photos/10210525/pexels-photo-10210525.jpeg` (5616 × 3744)
   - `pexels-796606.jpg`: `https://images.pexels.com/photos/796606/pexels-photo-796606.jpeg` (5455 × 3522)
2. Run `npx tsx scripts/prepare-photos-landing.ts` (or add `christmas`, `halloween` or `congrats` to build one pair).

This file does not cover the hero scene (`public/mood/scene/garden-*.webp`) or the older `ex-grad-*.webp` pair. The earlier Halloween photo (GilPe, Bergem) and Congrats photo (oatsy40, party poppers) are no longer used.
