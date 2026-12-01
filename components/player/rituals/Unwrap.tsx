"use client";

import { RitualShell } from "./RitualShell";
import type { RitualProps } from "./types";

/**
 * Christmas: unwrap the gift (Requirement 41). Drag the paper to the right to tear it, or press the button.
 * Wish: golden light. Dread: the lid opens on darkness, then "Look inside".
 * Stub visuals; the art task replaces the children only.
 */
export function Unwrap(props: RitualProps) {
  return (
    <RitualShell
      {...props}
      kind="unwrap"
      actionLabel="Unwrap the gift"
      againLabel="Look inside"
      hint="Tear the paper, or press the button."
      againHint="Something is in there. Press Look inside."
      drag="right"
      sounds={{ gesture: "tear", reward: "chime", dud: "creak" }}
      announce={{ reward: "The gift is open.", dud: "The lid opens. It is dark inside." }}
    >
      {({ step }) => (
        <>
          <div className="rv-gift-box" />
          <div className="rv-gift-lid" />
          {(step === "dud" || step === "again") && <div className="rv rv-dark" />}
          <div className="rv-gift-paper" />
          {step === "reward" && <div className="rv rv-glow" />}
        </>
      )}
    </RitualShell>
  );
}
