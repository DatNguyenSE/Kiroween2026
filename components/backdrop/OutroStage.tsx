"use client";

import { useEffect, useRef } from "react";
import { useBackdrop } from "./BackdropProvider";
import { SoundToggle } from "./SoundToggle";

/**
 * Shown while the rest of the video plays after a successful publish. The form is
 * hidden so the footage is the whole scene; Skip jumps straight to the share section.
 */
export function OutroStage() {
  const { skipOutro } = useBackdrop();
  const skip = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    skip.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="outro-stage" data-testid="outro-stage">
      <p className="visually-hidden" role="status">
        Sealing your letter. Your link appears in a moment.
      </p>
      <div className="outro-controls">
        <SoundToggle />
        <button ref={skip} type="button" className="btn btn-ghost btn-small" onClick={skipOutro} data-testid="outro-skip">
          Skip
        </button>
      </div>
    </div>
  );
}
