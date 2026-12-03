# Wooden box (components/player/box3d)

Textures are built by `npx tsx scripts/prepare-box-assets.ts` into `public/textures/box/`. Wood maps come from Poly Haven, where every asset is CC0 ([license page](https://polyhaven.com/license), checked 2026-12-03). The carvings are SVG motifs drawn in that script, so they are original work of the project (MIT).

| Output file | What it shows | Source | Author | License |
|---|---|---|---|---|
| `walnut-diff.webp`, `walnut-nor.webp`, `walnut-rough.webp` | Dark wood, graded toward walnut | [dark_wood](https://polyhaven.com/a/dark_wood) (1k JPG: diff, nor_gl, rough) | Poly Haven | CC0 |
| `ebony-diff.webp` | The same dark wood stained near black | [dark_wood](https://polyhaven.com/a/dark_wood) | Poly Haven | CC0 |
| `oak-diff.webp`, `oak-nor.webp`, `oak-rough.webp` | Light oak veneer, turned 90 degrees so the grain runs across | [oak_veneer_01](https://polyhaven.com/a/oak_veneer_01) | Poly Haven | CC0 |
| `christmas-lid-*.webp`, `christmas-front-*.webp` | Walnut with carved fir branches and pine cones | Poly Haven dark_wood plus code-drawn carving | Poly Haven; carving: project | CC0 (wood), MIT (carving) |
| `halloween-lid-*.webp`, `halloween-front-*.webp` | Ebony with carved pumpkins and bats | Poly Haven dark_wood plus code-drawn carving | Poly Haven; carving: project | CC0 (wood), MIT (carving) |
| `congrats-lid-*.webp`, `congrats-front-*.webp` | Oak with a carved laurel wreath | Poly Haven oak_veneer_01 plus code-drawn carving | Poly Haven; carving: project | CC0 (wood), MIT (carving) |

Reused without change (already recorded elsewhere): `public/photo/spirit/table.webp` and `candle.webp` (docs/attributions/spirit.md), `public/photo/box/card.webp` (docs/attributions/box.md).

No 3D model files are used: the box, hardware, candies, ghost, star and confetti are built in code with three.js geometry. Metal, velvet, silk, foil and paper are three.js materials.

The 2D fallback (no WebGL) is built from the same wood textures in CSS. It is not a photograph of a real wooden box; no suitable CC0 photo was found within the time budget.
