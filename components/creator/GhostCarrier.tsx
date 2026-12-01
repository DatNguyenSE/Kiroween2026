"use client";

/**
 * Dread Creator only: the ghost that carries the step panel in and holds it like a sign (creator.css `.gh`).
 *
 * The picture is drawn twice in two identical boxes: the whole ghost behind the panel, and only its hand in
 * front of the panel (a clip-path of the same picture), so the hand grips the panel's edge. Both boxes run the
 * same animations, so they never drift apart. The ghost is decorative: hidden from assistive technology and
 * from the pointer.
 *
 * Every step change plays one reaction, picked by step (`gh-react-<step>`). Changing the class changes the
 * animation name, which restarts it.
 */
export const GHOST_SRC = "/mood/dread/ghost-carrier.webp";

export function GhostCarrier({ step }: { step: string }) {
  return (
    <>
      <span className={`gh gh-back gh-react-${step}`} aria-hidden="true">
        <span className="gh-float">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="gh-img" src={GHOST_SRC} alt="" draggable={false} />
          <span className="gh-eyes" />
        </span>
      </span>
      <span className={`gh gh-front gh-react-${step}`} aria-hidden="true">
        <span className="gh-float">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="gh-img" src={GHOST_SRC} alt="" draggable={false} />
        </span>
      </span>
    </>
  );
}
