"use client";

import type { CSSProperties } from "react";
import { preload } from "react-dom";
import { RITUAL } from "@/lib/config";
import { RitualShell } from "./RitualShell";
import type { RitualProps } from "./types";
import "./knock.css";

/**
 * Halloween: knock on the door RITUAL.knocks times (Requirement 41), on real photographs
 * (rituals-contract.md "Image policy"; sources in docs/attributions/halloween.md, made by
 * scripts/prepare-photos-halloween.ts).
 *
 * Wait (both moods, identical): a real front door at dusk, the lamp, the lanterns and the jack-o'-lanterns
 * lit, the door glass warm. Each knock shakes the door leaf (a cut-out of the same photo, aligned to it)
 * and one of three small lights by the step comes on.
 * Wish (`reward`): the leaf swings open on a lamplit old-house hallway, then a child in a sheet-ghost
 * costume holding up a jack-o'-lantern pail steps in front of the doorway: "Trick or treat!".
 * Dread (`dud`, then `again`): the same door turns to night, the glass goes dark and the candles die, the
 * leaf creaks open on the same hallway, dark and empty (only inside the door opening), then "Close the door".
 *
 * Layout: every layer sits in `.kn-frame`, a 9:16 box that covers the stage like the photos
 * (knock.css). Positions are fractions of that box, so the cut-out leaf always lands on the photo's leaf.
 * Nothing is placed with a transform: reduced motion resets every transform under `.ritual-visual`.
 */

const PHOTO = "/photo/halloween";

/** The door leaf in the door photos, in frame fractions (measured on door-wish.webp). */
const LEAF = { x: 0.292, y: 0.226, w: 0.405, h: 0.502 } as const;
/** The door glass, in frame fractions (the same numbers as GLASS in the prepare script). */
const GLASS = { x0: 0.357, y0: 0.27, x1: 0.633, y1: 0.49 } as const;
/** Lit things in the photo: x, y, radius (fractions of the frame width), and a delay for the flicker. */
const LIGHTS: Array<[number, number, number, number]> = [
  [0.475, 0.055, 0.15, 0],
  [0.741, 0.785, 0.12, -1.3],
  [0.826, 0.865, 0.15, -2.6],
  [0.187, 0.75, 0.07, -0.7],
  [0.1, 0.845, 0.07, -2],
  [0.853, 0.76, 0.06, -3.1],
];

const pct = (n: number) => `${(n * 100).toFixed(3)}%`;

/** A layer placed in frame fractions. */
function box(x: number, y: number, w: number, h: number): CSSProperties {
  return { left: pct(x), top: pct(y), width: pct(w), height: pct(h) };
}

/**
 * The ghost cut-out (640 x 1080) on the top step, centered on the door, a little nearer than the door.
 * Its width keeps the photo's aspect in the 9:16 frame: height * (640 / 1080) * (16 / 9).
 */
const GHOST_H = 0.56;
const GHOST_W = GHOST_H * (640 / 1080) * (16 / 9);
const GHOST_BOX = box(LEAF.x + LEAF.w / 2 - GHOST_W / 2, 0.3, GHOST_W, GHOST_H);

/** The leaf cut out of a door photo: the same picture, scaled and shifted so it lines up with the leaf. */
function leafPhoto(file: string): CSSProperties {
  return {
    backgroundImage: `url(${PHOTO}/${file})`,
    backgroundSize: `${pct(1 / LEAF.w)} ${pct(1 / LEAF.h)}`,
    backgroundPosition: `${pct(LEAF.x / (1 - LEAF.w))} ${pct(LEAF.y / (1 - LEAF.h))}`,
  };
}

/** The glass inside the leaf, in leaf fractions, so it shakes and swings with the door. */
const GLASS_IN_LEAF = box(
  (GLASS.x0 - LEAF.x) / LEAF.w,
  (GLASS.y0 - LEAF.y) / LEAF.h,
  (GLASS.x1 - GLASS.x0) / LEAF.w,
  (GLASS.y1 - GLASS.y0) / LEAF.h,
);

export function Knock(props: RitualProps) {
  // Both payoffs are fetched during the wait, so neither waits on the network after the third knock.
  // Both are fetched in both moods, so the network traffic does not reveal the mood either.
  preload(`${PHOTO}/door-dread.webp`, { as: "image" });
  preload(`${PHOTO}/ghost.webp`, { as: "image" });
  preload(`${PHOTO}/hall-warm.webp`, { as: "image" });
  preload(`${PHOTO}/hall.webp`, { as: "image" });
  return (
    <RitualShell
      {...props}
      kind="knock"
      actionLabel="Knock on the door"
      againLabel="Close the door"
      hint="Knock three times."
      againHint="Nobody is there. Press Close the door."
      presses={RITUAL.knocks}
      sounds={{ gesture: "knock", reward: "chime", dud: "creak" }}
      announce={{
        progress: (n, of) => `Knock ${n} of ${of}.`,
        reward: "The door opens. A little ghost says: Trick or treat!",
        dud: "The door creaks open. The hallway is empty.",
      }}
    >
      {({ step, count }) => (
        <div className="kn-scene" data-knock={count}>
          <div className="kn-frame">
            <div className="kn-photo kn-dusk" style={{ backgroundImage: `url(${PHOTO}/door-wish.webp)` }} />
            <div className="kn-photo kn-night" style={{ backgroundImage: `url(${PHOTO}/door-dread.webp)` }} />

            {/* The lamp, the lanterns and the pumpkins breathe gently; in Dread they go out one by one. */}
            <div className="kn-lights">
              {LIGHTS.map(([x, y, r, delay], i) => (
                <i key={i} style={{ ...box(x - r, y - r * (9 / 16), r * 2, r * 2 * (9 / 16)), animationDelay: `${delay}s`, transitionDelay: `${0.35 + i * 0.12}s` }} />
              ))}
            </div>

            {/* Behind the leaf, only inside the door opening: the old house's hallway, lamplit (Wish) or
                dark (Dread), seen as the door opens. */}
            <div className="kn-doorway" style={box(LEAF.x, LEAF.y, LEAF.w, LEAF.h)}>
              <i className="kn-doorway-warm" style={{ backgroundImage: `url(${PHOTO}/hall-warm.webp)` }} />
              <i className="kn-doorway-dark" style={{ backgroundImage: `url(${PHOTO}/hall.webp)` }} />
            </div>
            <div className="kn-hinge" style={box(LEAF.x, LEAF.y, LEAF.w, LEAF.h)}>
              <div className="kn-leaf">
                <div className="kn-leaf-shake">
                  <i className="kn-leaf-photo" style={leafPhoto("door-wish.webp")} />
                  <i className="kn-leaf-photo kn-leaf-night" style={leafPhoto("door-dread.webp")} />
                  <i className="kn-glass" style={GLASS_IN_LEAF} />
                  <i className="kn-leaf-shade" />
                </div>
              </div>
            </div>

            {/* Three small candle lights by the step count the knocks. */}
            <div className="kn-count" style={box(0.39, 0.745, 0.22, 0.03)}>
              {Array.from({ length: RITUAL.knocks }, (_, i) => (
                <i key={i} className={i < count ? "on" : undefined} />
              ))}
            </div>

            <div className="kn-burst" />
            {/* The trick-or-treater, cut out with a soft edge, steps onto the porch in front of the doorway. */}
            <div className="kn-ghost" style={{ ...GHOST_BOX, backgroundImage: `url(${PHOTO}/ghost.webp)` }} />
            <div className="kn-shade" />
          </div>
          {/* The words appear only with the reward, so nothing mood-specific exists before the gesture. */}
          <div className="kn-bubble">{step === "reward" ? "Trick or treat!" : null}</div>
        </div>
      )}
    </RitualShell>
  );
}
