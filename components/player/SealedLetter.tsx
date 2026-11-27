"use client";

import { Drips, WaxSeal } from "../decor";

interface Props {
  recipientName: string;
  senderName: string | null;
  onOpen: () => void;
  openLabel?: string;
}

/**
 * The signature interaction: a sealed parchment letter. Copy stays
 * twist-free and carries no warning (Requirement 8.1, 8.2).
 */
export function SealedLetter({ recipientName, senderName, onOpen, openLabel = "Open Letter" }: Props) {
  return (
    <div className="letter-wrap" data-testid="sealed-letter">
      <div>
        <p className="letter-kicker">A personal greeting from Wish &amp; Dread</p>
        <div className="envelope parchment">
          <div className="flap" />
          <Drips still count={3} />
          <WaxSeal className="wax-seal" />
          <div className="address">
            <div className="to">For {recipientName || "you"}</div>
            <div className="from">{senderName ? `Sealed by ${senderName}` : "Sealed by someone who knows you"}</div>
          </div>
        </div>
        <div className="letter-actions">
          <button type="button" className="btn btn-primary" onClick={onOpen} autoFocus data-testid="open-letter">
            {openLabel}
          </button>
          <p className="hint">Best with sound. It starts muted, and you can turn sound on anytime.</p>
        </div>
      </div>
    </div>
  );
}
