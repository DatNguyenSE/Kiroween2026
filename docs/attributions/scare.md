# Scare effects and sounds: attributions

## Photos (`public/photo/scare/`)

Processed with `sharp` (crop, grade, WebP). The processing script is `.local-shots/prepare-photos-scare.mjs` (local, not tracked); sources are kept in `.local-shots/photo-src/scare/`.

| Output file | What it shows | Author | Source page | License |
|---|---|---|---|---|
| `cracked-glass.webp` | Shattered laminated safety glass of a train window, cropped square around the impact point and high-passed to white cracks on black (screen-blended in `ImpactOverlay`) | Wolfmann (own work) | https://commons.wikimedia.org/wiki/File:Shattered_laminated_glass_in_broken_window_in_railway_tram_train_carriage_Close-up_Cracks_fragments_visual_effects_patterns_NORWAY_Knust_vindu_i_togvogn_med_laminert_sikkerhetsglass_sprekker_sm%C3%A5biter_lyseffekter_2019-02-11_DSC03338.jpg | CC BY-SA 4.0 (the modified file is shared under the same license) |
| `blood.webp` | The wet inside of a pot of moulage fake blood, cropped (no label) and graded deep red; fill of the SVG handprint, smear and drips | U.S. Air Force photo, Staff Sgt. Kristin Ruleau | https://commons.wikimedia.org/wiki/File:Fake_blood.jpg | Public domain (work of the U.S. federal government) |

## Sounds (`public/sfx/`)

Original, synthesized from noise and sine waves by `scripts/generate-sfx.ts` (`npm run sfx:generate`), MIT like the rest of the repository: `whisper.m4a`, `heartbeat.m4a`, `scrape.m4a`, `candleout.m4a`, `crawl.m4a`, `slam.m4a`, `scream.m4a`.
