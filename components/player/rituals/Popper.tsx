"use client";

import { RitualShell } from "./RitualShell";
import type { RitualProps } from "./types";

/** Fixed confetti, so every render matches. */
const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  left: 8 + ((i * 41) % 84),
  top: 2 + ((i * 17) % 30),
  delay: (i % 6) * 0.08,
  color: ["#f1c232", "#d8434f", "#4a8fd6", "#5bbf6a", "#b07ad8"][i % 5],
}));

/**
 * Congrats (and "Something else"): pull the party popper string down, or press the button (Requirement 41).
 * Wish: confetti. Dread: the popper fizzles and one streamer droops, then "Pull it again".
 * Stub visuals; the art task replaces the children only.
 */
export function Popper(props: RitualProps) {
  return (
    <RitualShell
      {...props}
      kind="popper"
      actionLabel="Pull the popper"
      againLabel="Pull it again"
      hint="Pull the string, or press the button."
      againHint="It only fizzled. Press Pull it again."
      drag="down"
      // A dud fizzles instead of popping.
      sounds={{ gesture: "pop", reward: "chime", dud: "fizzle", dudOnly: true }}
      announce={{ reward: "Pop! Confetti everywhere.", dud: "The popper fizzles." }}
    >
      {({ step }) => (
        <>
          <div className="rv-cone" />
          <div className="rv-string" />
          {(step === "dud" || step === "again") && <div className="rv rv-streamer" />}
          {step === "reward" && (
            <div className="rv rv-confetti">
              {CONFETTI.map((c, i) => (
                <i key={i} style={{ left: `${c.left}%`, top: `${c.top}%`, background: c.color, animationDelay: `${c.delay}s` }} />
              ))}
            </div>
          )}
        </>
      )}
    </RitualShell>
  );
}
