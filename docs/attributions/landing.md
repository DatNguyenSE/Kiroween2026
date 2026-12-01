# Landing page example banners: attributions

Built by `npx tsx scripts/prepare-photos-landing.ts` (Requirement 40). Each banner is a real photograph from Wikimedia Commons, cropped to 2:1 and color graded by the script: a light warm grade for the Wish picture, and a night grade of the same crop for its Dread twin (navy moonlight, desaturated, vignette, drawn low fog, warm candle glows, one red accent). The edited files are adaptations; the CC BY-SA 4.0 sources keep that license for the derived pictures. The docs agent merges this table into `docs/ATTRIBUTIONS.md`.

Licenses were read from the Commons API (`prop=imageinfo`, `extmetadata.LicenseShortName` and `Artist`) on 2026-12-02, and each source was matched to the local original by its SHA-1 or by its exact size.

| Output file | What it shows | Photographer | Source page | License |
|---|---|---|---|---|
| `public/photo/landing/ex-christmas-wish.webp` | A log cabin in deep snow below a wooded mountain, with the windows lit and a string of warm lights drawn on the eave | Mænsard vokser | [Traditional norwegian wood cabin (hytte) in Rekdalsetra with snow, Rekdal, Vestnes, Norway 2017-12-29](https://commons.wikimedia.org/wiki/File:Traditional_norwegian_wood_cabin_(hytte)_in_Rekdalsetra_with_snow_-_Rekdal,_Vestnes,_Norway_2017-12-29.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `public/photo/landing/ex-christmas-dread.webp` | The same cabin at night: amber windows, low fog, and the moon below composited in blood red | Mænsard vokser | same as above | CC BY-SA 4.0 |
| `public/photo/landing/ex-halloween-wish.webp` | Carved jack-o'-lanterns on a straw bale and a doorstep, with a witch hat | GilPe | [Luxembourg, Jack-o'-lanterns in Bergem](https://commons.wikimedia.org/wiki/File:Luxembourg,_Jack-o%27-lanterns_in_Bergem.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `public/photo/landing/ex-halloween-dread.webp` | The same doorstep after dark, lit only from inside the lanterns | GilPe | same as above | CC BY-SA 4.0 |
| `public/photo/landing/ex-congrats-wish.webp` | Four party poppers and an orange balloon on a white party table with confetti | oatsy40 (via Flickr) | [Balloon & Party Poppers (16346732182)](https://commons.wikimedia.org/wiki/File:Balloon_%26_Party_Poppers_(16346732182).jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `public/photo/landing/ex-congrats-dread.webp` | The same table after the party: dark room, one cold light, the balloon turned blood red | oatsy40 (via Flickr) | same as above | CC BY 2.0 |
| (composited into `ex-christmas-dread.webp`) | The full Moon near perigee, tinted red | Sneeuwschaap | [2014-08-10, full Moon near perigee](https://commons.wikimedia.org/wiki/File:2014-08-10,_full_Moon_near_perigee.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

## Reproduce

1. Download the originals into `.local-shots/photo-src/` (ignored by Git) with these names: `christmas-cabin.jpg` (full size, 3648 × 2736), `halloween-bergem.jpg` (the 3840 px wide Commons rendering), `congrats-poppers.jpg` (full size, 3264 × 2448), `moon-perigee.jpg` (full size, 1050 × 1050).
2. Run `npx tsx scripts/prepare-photos-landing.ts` (or add `christmas`, `halloween` or `congrats` to build one pair).

This file does not cover the hero scene (`public/mood/scene/garden-*.webp`) or the older `ex-grad-*.webp` pair, which this task did not change.
