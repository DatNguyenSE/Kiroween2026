/**
 * Asset URLs and the per-occasion look of the wooden box (components/player/box3d). Pure data, safe for the
 * server and the client. Textures come from scripts/prepare-box-assets.ts (CC0 Poly Haven wood, carvings
 * drawn in code); see docs/attributions/box3d.md.
 */
export type WoodTheme = "christmas" | "halloween" | "congrats";
export type WoodStage = "closed" | "locked" | "opening" | "open" | "lettered" | "burst";

const T = "/textures/box";

export interface ThemeLook {
  wood: "walnut" | "ebony" | "oak";
  /** Plain wood maps for the sides, the lid edges and the underside of the lid. */
  diff: string;
  nor: string;
  rough: string;
  lidDiff: string;
  lidNor: string;
  frontDiff: string;
  frontNor: string;
  /** Lacquer: a thin clear coat over the wood. */
  clearcoat: number;
  /** Hardware: corners, hinges and the hasp. */
  metal: { color: string; roughness: number; metalness: number; rust: boolean };
  /** A gold inlay line around the lid (Congrats). */
  inlay: boolean;
  lining: { color: string; sheen: string; sheenRoughness: number; roughness: number };
  /** The warm light that spills out when the lid opens. */
  inside: string;
}

function maps(theme: WoodTheme, wood: ThemeLook["wood"]) {
  const plain = wood === "ebony" ? "walnut" : wood;
  return {
    diff: `${T}/${wood}-diff.webp`,
    nor: `${T}/${plain}-nor.webp`,
    rough: `${T}/${plain}-rough.webp`,
    lidDiff: `${T}/${theme}-lid-diff.webp`,
    lidNor: `${T}/${theme}-lid-nor.webp`,
    frontDiff: `${T}/${theme}-front-diff.webp`,
    frontNor: `${T}/${theme}-front-nor.webp`,
  };
}

export const LOOK: Record<WoodTheme, ThemeLook> = {
  christmas: {
    wood: "walnut",
    ...maps("christmas", "walnut"),
    clearcoat: 0.35,
    metal: { color: "#b8883e", roughness: 0.32, metalness: 1, rust: false },
    inlay: false,
    lining: { color: "#6e0b14", sheen: "#ff8a8a", sheenRoughness: 0.45, roughness: 0.95 },
    inside: "#ffb866",
  },
  halloween: {
    wood: "ebony",
    ...maps("halloween", "ebony"),
    clearcoat: 0.22,
    metal: { color: "#5a4033", roughness: 0.78, metalness: 0.55, rust: true },
    inlay: false,
    lining: { color: "#3a1240", sheen: "#c58ad6", sheenRoughness: 0.45, roughness: 0.95 },
    inside: "#ffa04a",
  },
  congrats: {
    wood: "oak",
    ...maps("congrats", "oak"),
    clearcoat: 0.4,
    metal: { color: "#d4a94e", roughness: 0.22, metalness: 1, rust: false },
    inlay: true,
    lining: { color: "#c9b998", sheen: "#fff1d6", sheenRoughness: 0.25, roughness: 0.55 },
    inside: "#ffd38a",
  },
};

export const CARD_PAPER_URL = "/photo/box/card.webp";

/** Every texture one theme needs (the preload list). */
export function themeTextures(theme: WoodTheme): string[] {
  const l = LOOK[theme];
  return [l.diff, l.nor, l.rough, l.lidDiff, l.lidNor, l.frontDiff, l.frontNor, CARD_PAPER_URL];
}

/** Box size in scene units (about 4 units to the meter): body, lid and the gap at the seam. */
export const DIM = {
  w: 1,
  d: 0.68,
  bodyH: 0.36,
  lidH: 0.13,
  wall: 0.055,
  seam: 0.006,
  radius: 0.022,
};
