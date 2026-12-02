"use client";
import type { PlayableCard } from "@/lib/cards/types";
import { WaxSeal, type WaxTone } from "../decor";
import "./envelope.css";
/**
 * One photographed envelope for every occasion (aged paper with torn edges, public/photo/envelope). The
 * occasion shows only in the wax color and one real detail tucked under the seal; Wish and Dread of one
 * occasion are identical (38.1).
 */
export const WAX_TONE: Record<PlayableCard["theme"], WaxTone> = {
  christmas: "oxblood",
  halloween: "plum",
  congrats: "gold",
};
/** Longer names get smaller handwriting so "For …" never runs into the seal at 360 px (names allow 60). */
const LONG_NAME = 14;
const VERY_LONG_NAME = 26;
/**
 * The paper layers of the envelope: the sheet with its cast shadow, the flap, the occasion detail and the
 * candle light over them. Shared by the sealed letter and the small envelope on the seance table.
 */
export function EnvelopePaper({ theme, open = false }: { theme: PlayableCard["theme"]; open?: boolean }) {
  return (
    <>
      <span className="env-body" aria-hidden="true" />
      <span className={`env-flap${open ? " is-open" : ""}`} aria-hidden="true" />
      {/* The detail lay on the flap; once the flap is lifted it is gone with it. */}
      {!open && (
        <span className={`env-detail env-detail-${theme}`} aria-hidden="true">
          <span className="env-detail-photo" />
        </span>
      )}
      <span className="env-glow" aria-hidden="true" />
      <span className="env-shade" aria-hidden="true" />
    </>
  );
}
interface Props {
  recipientName: string;
  senderName: string | null;
  /** The occasion picks the wax and the detail; Wish and Dread cards of one occasion share it (38.1). */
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
 * The sealed envelope on the candlelit table. Copy stays twist-free and carries no warning (Requirement 8.1,
 * 8.2). The envelope wiggles once and the seal glints once as a quiet invitation to open it (38.2).
 */
export function SealedLetter({ recipientName, senderName, theme, onOpen, openLabel = "Open Letter", refusing = false }: Props) {
  const name = recipientName || "you";
  return (
    <div className={`letter-wrap${refusing ? " is-refusing" : ""}`} data-testid={refusing ? "letter-refuse" : "sealed-letter"} data-theme={theme}>
      {/* Refuse: one candle off-screen gutters, a single slow dip of warm light (no flashes). */}
      {refusing && <span className="refuse-candle" aria-hidden="true" />}
      <div>
        <p className="letter-kicker">A personal greeting from Wish &amp; Dread</p>
        <div className={`envelope env-photo env-${theme}${refusing ? " env-refuse" : ""}`}>
          <EnvelopePaper theme={theme} />
          <WaxSeal className="wax-seal" tone={WAX_TONE[theme]} />
          <span className="seal-glint" aria-hidden="true" />
          <div className="address">
            <div className={`to${name.length > VERY_LONG_NAME ? " is-very-long" : name.length > LONG_NAME ? " is-long" : ""}`}>For {name}</div>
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
