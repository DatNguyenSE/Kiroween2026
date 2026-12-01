/**
 * The figures that lunge out in the Dread video Templates (Requirement 37.3). Original SVG, rasterized
 * by scripts/generate-scene-clips.ts. Stylized: hollow eyes, blood at the mouth, no wounds (39.3).
 * viewBox 0 0 400 520, transparent background.
 */

const eyes = (cx1: number, cx2: number, cy: number, rx = 30, ry = 40) => `
  <ellipse cx="${cx1}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#hole)"/>
  <ellipse cx="${cx2}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#hole)"/>
  <circle cx="${cx1 + 3}" cy="${cy + 6}" r="6" fill="#ff2a1a"/>
  <circle cx="${cx2 - 3}" cy="${cy + 6}" r="6" fill="#ff2a1a"/>
  <circle cx="${cx1 + 3}" cy="${cy + 6}" r="16" fill="#ff2a1a" opacity="0.18"/>
  <circle cx="${cx2 - 3}" cy="${cy + 6}" r="16" fill="#ff2a1a" opacity="0.18"/>`;

const defs = `
  <defs>
    <radialGradient id="skin" cx="0.5" cy="0.42" r="0.62">
      <stop offset="0" stop-color="#e4ddcd"/><stop offset="0.65" stop-color="#a49d8c"/><stop offset="1" stop-color="#4a463d"/>
    </radialGradient>
    <radialGradient id="hole" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#000"/><stop offset="0.8" stop-color="#090000"/><stop offset="1" stop-color="#2a0606"/>
    </radialGradient>
    <linearGradient id="veil" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f4f0e6" stop-opacity="0.95"/><stop offset="1" stop-color="#f4f0e6" stop-opacity="0.15"/>
    </linearGradient>
    <radialGradient id="pump" cx="0.5" cy="0.45" r="0.6">
      <stop offset="0" stop-color="#d9631f"/><stop offset="0.7" stop-color="#8a3510"/><stop offset="1" stop-color="#3a1505"/>
    </radialGradient>
    <radialGradient id="fire" cx="0.5" cy="0.5" r="0.55">
      <stop offset="0" stop-color="#fff2a8"/><stop offset="0.45" stop-color="#ffb020"/><stop offset="1" stop-color="#c2360a"/>
    </radialGradient>
  </defs>`;

/** A long open mouth with uneven teeth and blood running from the corners. */
const mouth = (y: number) => `
  <path d="M138 ${y}c20 52 104 52 124 0-14 74-110 74-124 0Z" fill="#120404"/>
  <path d="M142 ${y + 4}l10 18 11-14 11 18 11-15 11 19 11-15 11 18 11-15 11 18 11-17" stroke="#e0d9c8" stroke-width="5" fill="none" stroke-linejoin="round"/>
  <path d="M141 ${y + 10}c-4 22 0 44-5 70M259 ${y + 10}c5 18 1 34 6 54" stroke="#8a0d12" stroke-width="8" stroke-linecap="round" fill="none"/>
  <circle cx="136" cy="${y + 84}" r="7" fill="#8a0d12"/>`;

const face = (top: number) => `
  <path d="M90 ${top}c0 120 40 230 110 262 70-32 110-142 110-262Z" fill="url(#skin)"/>
  ${eyes(150, 250, top + 86)}
  <path d="M112 ${top + 34}l62 22M288 ${top + 34}l-62 22" stroke="#2a2620" stroke-width="9" stroke-linecap="round"/>
  <path d="M196 ${top + 124}l-10 26h28Z" fill="#3a352d" opacity="0.7"/>
  ${mouth(top + 166)}`;

/** Anniversary: the bride under her veil. */
export const veilBride = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520">${defs}
  <path d="M40 120C60 20 340 20 360 120c30 140 20 300 30 400H10C20 420 10 260 40 120Z" fill="url(#veil)"/>
  ${face(110)}
  <path d="M70 110C100 40 300 40 330 110c-60-26-200-26-260 0Z" fill="#f4f0e6" opacity="0.9"/>
  <circle cx="200" cy="58" r="14" fill="#c8c0ae"/><circle cx="176" cy="66" r="10" fill="#c8c0ae"/><circle cx="224" cy="66" r="10" fill="#c8c0ae"/>
</svg>`;

/** Birthday: a pale party guest in a torn paper hat. */
export const partyGuest = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520">${defs}
  <path d="M200 0l-70 120h140Z" fill="#6e0f14"/>
  <path d="M168 54l16 6M154 80l30 10M214 40l14 10M222 74l22 12" stroke="#d9c25a" stroke-width="6" stroke-linecap="round"/>
  <path d="M130 120l16-12 12 14 14-12 14 12 14-12 14 12 14-12 12 14 16-14" stroke="#cfc8b6" stroke-width="8" fill="none"/>
  <circle cx="200" cy="0" r="16" fill="#cfc8b6"/>
  ${face(120)}
</svg>`;

/** Halloween: a jack-o'-lantern head with fire behind its eyes and mouth. */
export const lanternDemon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520">${defs}
  <path d="M196 96c0-40 14-66 40-80-6 30-10 56-6 82Z" fill="#2a3a14"/>
  <ellipse cx="130" cy="290" rx="100" ry="180" fill="url(#pump)"/>
  <ellipse cx="270" cy="290" rx="100" ry="180" fill="url(#pump)"/>
  <ellipse cx="200" cy="290" rx="110" ry="196" fill="url(#pump)"/>
  <path d="M200 96v388M120 130c-30 100-30 220 0 320M280 130c30 100 30 220 0 320" stroke="#5a200a" stroke-width="5" fill="none" opacity="0.7"/>
  <path d="M100 210l70 20-22 54ZM300 210l-70 20 22 54Z" fill="url(#fire)"/>
  <path d="M184 300l16-30 16 30Z" fill="url(#fire)"/>
  <path d="M86 340c40 60 188 60 228 0-6 90-222 90-228 0Z" fill="url(#fire)"/>
  <path d="M110 352l18 24 20-22 20 26 18-24 16 28 18-26 20 24 18-22 22 22" stroke="#7a2a0a" stroke-width="10" fill="none" stroke-linejoin="round"/>
  <path d="M98 360c-6 30 -2 60 -8 92" stroke="#8a0d12" stroke-width="9" stroke-linecap="round"/>
</svg>`;

/** Congrats: a grinning ghost that tears through the confetti. */
export const grinningGhost = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520">${defs}
  <path d="M60 220C60 70 130 10 200 10s140 60 140 210v300l-36-30-36 30-34-30-34 30-34-30-34 30-36-30-36 30Z" fill="#eae4d6" opacity="0.96"/>
  ${eyes(150, 250, 170, 34, 46)}
  ${mouth(250)}
  <path d="M60 300c-30 40-50 80-46 130M340 300c30 40 50 80 46 130" stroke="#eae4d6" stroke-width="22" stroke-linecap="round" fill="none"/>
</svg>`;

export const FIGURES = { veilBride, partyGuest, lanternDemon, grinningGhost } as const;
export type FigureName = keyof typeof FIGURES;
