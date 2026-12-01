"use client";

import { RITUAL } from "@/lib/config";
import { RitualShell } from "./RitualShell";
import type { RitualProps } from "./types";

/**
 * Halloween: knock on the door RITUAL.knocks times (Requirement 41).
 * Wish: a friendly ghost with a candy basket says "Trick or treat!". Dread: the door creaks open on an
 * empty hallway, then "Close the door".
 * Stub visuals; the art task replaces the children only.
 */
export function Knock(props: RitualProps) {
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
        reward: "The door opens. A friendly ghost says: Trick or treat!",
        dud: "The door creaks open. The hallway is empty.",
      }}
    >
      {({ step, count }) => (
        <>
          <div className="rv-door-frame">
            {step === "reward" && (
              <div className="rv rv-ghost">
                <span>Trick or treat!</span>
              </div>
            )}
            {(step === "dud" || step === "again") && <div className="rv rv-hall" />}
            <div className="rv-door" />
          </div>
          <div className="rv-knocks">
            {Array.from({ length: RITUAL.knocks }, (_, i) => (
              <i key={i} className={i < count ? "on" : undefined} />
            ))}
          </div>
        </>
      )}
    </RitualShell>
  );
}
