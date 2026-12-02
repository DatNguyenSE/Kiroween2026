"use client";
import type { PlayableCard } from "@/lib/cards/types";
import { WaxSeal } from "../decor";
/**
 * Occasions whose envelope is an illustration (public/mood/envelope/<theme>.webp) with its own flap drawn in.
 * The others still use the CSS envelope until their art is added.
 */
export const ENVELOPE_ART: ReadonlySet<PlayableCard["theme"]> = new Set(["halloween"]);
interface Props {
  recipientName: string;
  senderName: string | null;
  /** The occasion picks the envelope; Wish and Dread cards of one occasion share it (38.1). */
  theme: PlayableCard["theme"];
  onOpen: () => void;
  openLabel?: string;
  /**
   * Dread spirit flow, after the Open Letter tap: the envelope shudders and the seal holds (scene `refuse`).
   * The button is gone, so nothing can be tapped twice.
   */
  refusing?: boolean;
}
/**
 * The sealed envelope. Copy stays twist-free and carries no warning (Requirement 8.1, 8.2). The envelope
 * wiggles once and the seal glints once as a quiet invitation to open it (38.2).
 */
export function SealedLetter({ recipientName, senderName, theme, onOpen, openLabel = "Open Letter", refusing = false }: Props) {
  const art = ENVELOPE_ART.has(theme);
  return (
    <div className={`letter-wrap${refusing ? " is-refusing" : ""}`} data-testid={refusing ? "letter-refuse" : "sealed-letter"} data-theme={theme}>
      {/* Refuse: one candle off-screen gutters, a single slow dip of warm light (no flashes). */}
      {refusing && <span className="refuse-candle" aria-hidden="true" />}
      <div>
        <p className="letter-kicker">A personal greeting from Wish &amp; Dread</p>
        <div className={`envelope env-${theme}${art ? " env-art" : ""}${refusing ? " env-refuse" : ""}`}>
          {!art && <div className="env-pattern" aria-hidden="true" />}
          {!art && <div className="flap" />}
          <WaxSeal className="wax-seal" />
          <span className="seal-glint" aria-hidden="true" />
          <div className="address">
            <div className="to">For {recipientName || "you"}</div>
            <div className="from">{senderName ? `Sealed by ${senderName}` : "Sealed by someone who knows you"}</div>
          </div>
        </div>
        {refusing ? (
          <div className="letter-actions">
            <p className="hint envelope-hint refuse-hint" role="status">
              The seal will not break.
            </p>
          </div>
        ) : (
          <div className="letter-actions">
            <button type="button" className="btn btn-primary" onClick={onOpen} autoFocus data-testid="open-letter">
              {openLabel}
            </button>
            <p className="hint envelope-hint">Break the seal to open. Best with sound on.</p>
          </div>
        )}
      </div>
    </div>
  );
}
