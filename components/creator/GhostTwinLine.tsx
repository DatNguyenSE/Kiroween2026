"use client";

import { ghostTwin, type GhostTheme } from "@/lib/cards/ghost";
import "./haunted.css";

/**
 * Dread Creator only (Requirement 42.5): under the opening text, a faint line in blood ink shows the
 * Ghost_Text the recipient will read after the scare. It is for the Sender's eyes; the Player computes the
 * same twin from the same trimmed fields, so what is shown here is what plays.
 */
export function GhostTwinLine({ text, theme, recipientName }: { text: string; theme: GhostTheme; recipientName: string }) {
  const twin = ghostTwin(text.trim(), theme, recipientName.trim());
  return (
    <p className="hc-ghost" data-testid="ghost-twin" aria-live="polite" aria-atomic="true">
      <span className="hc-ghost-label">What they will read later</span>
      <span className="hc-ghost-text">{twin}</span>
    </p>
  );
}
