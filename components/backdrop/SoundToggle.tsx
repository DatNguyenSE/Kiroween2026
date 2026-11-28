"use client";

import { useBackdrop } from "./BackdropProvider";

/** Mute control for the backdrop's sound (Requirement 29.10). */
export function SoundToggle({ className = "btn btn-ghost btn-small" }: { className?: string }) {
  const { muted, toggleMute } = useBackdrop();
  return (
    <button type="button" className={className} onClick={toggleMute} aria-pressed={muted} data-testid="backdrop-mute">
      {muted ? "Sound off" : "Sound on"}
    </button>
  );
}
