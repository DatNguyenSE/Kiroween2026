"use client";
import type { PlayableCard } from "@/lib/cards/types";
import { WaxSeal } from "../decor";
/**
 * Occasions whose envelope is an illustration (public/mood/envelope/<theme>.webp) with its own flap drawn in.
 * The others still use the CSS envelope until their art is added.
 */
const ENVELOPE_ART: ReadonlySet<PlayableCard["theme"]> = new Set(["halloween"]);
interface Props {
  recipientName: string;
  senderName: string | null;
  /** The occasion picks the envelope; Wish and Dread cards of one occasion share it (38.1). */
  theme: PlayableCard["theme"];
  onOpen: () => void;
  openLabel?: string;
}
/**
 * The sealed envelope. Copy stays twist-free and carries no warning (Requirement 8.1, 8.2). The envelope
 * wiggles once and the seal glints once as a quiet invitation to open it (38.2).
 */
export function SealedLetter({ recipientName, senderName, theme, onOpen, openLabel = "Open Letter" }: Props) {
  const art = ENVELOPE_ART.has(theme);
  return (
    <div className="letter-wrap" data-testid="sealed-letter" data-theme={theme}>
      <div>
        <p className="letter-kicker">A personal greeting from Wish &amp; Dread</p>
        <div className={`envelope env-${theme}${art ? " env-art" : ""}`}>
          {!art && <div className="env-pattern" aria-hidden="true" />}
          {!art && <div className="flap" />}
          <WaxSeal className="wax-seal" />
          <span className="seal-glint" aria-hidden="true" />
          <div className="address">
            <div className="to">For {recipientName || "you"}</div>
            <div className="from">{senderName ? `Sealed by ${senderName}` : "Sealed by someone who knows you"}</div>
          </div>
        </div>
        <div className="letter-actions">
          <button type="button" className="btn btn-primary" onClick={onOpen} autoFocus data-testid="open-letter">
            {openLabel}
          </button>
          <p className="hint envelope-hint">Break the seal to open. Best with sound on.</p>
        </div>
      </div>
    </div>
  );
}
