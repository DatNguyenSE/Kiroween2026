import { useState } from "react";
import type { Mood, OccasionId } from "@/lib/cards/types";

/**
 * Drawn pieces for the landing page: cards, envelopes, stamps, sparkles, occasion icons and the
 * step illustrations. Pure CSS and inline SVG, so they scale cleanly and need no extra assets.
 * Every piece takes the mood and changes its costume, never its size or position.
 */

export interface CardText {
  lead: string;
  title: string;
  lines: string[];
}

/** A greeting card face. `theme` picks paper and ink for Wish; every Dread card is the haunted letter. */
export function ShowCard({ mood, theme, text, className = "" }: { mood: Mood; theme: string; text: CardText; className?: string }) {
  return (
    <div className={`sc sc-${mood} sc-${theme} ${className}`} aria-hidden="true">
      <div className="sc-frame">
        <span className="sc-lead">{text.lead}</span>
        <span className="sc-title">{text.title}</span>
        {text.lines.map((l) => (
          <span key={l} className="sc-line">
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The last How it works step, played out: the card slides into the envelope, the flap folds down, the wax
 * seal is pressed on, then the link appears and gets copied (landing.css `.se`). "Seal it again" replays it
 * by mounting a fresh copy. Reduced motion shows the sealed envelope straight away.
 */
function SealAndSend({ mood }: { mood: Mood }) {
  const [take, setTake] = useState(0);
  return (
    <div className="sa-send">
      <div key={take} className="sa-send-art" aria-hidden="true">
        <div className={`se se-${mood}`}>
          <span className="se-back" />
          <span className="se-card" />
          <span className="se-front" />
          <span className="se-flap" />
          <span className="se-seal">
            <span>{mood === "dread" ? "D" : "W"}</span>
          </span>
        </div>
        <div className="sa-link">
          <span>wishanddread.app/c/••••••</span>
          <span className="sa-btn">
            <span className="sa-btn-a">Copy link</span>
            <span className="sa-btn-b">Copied</span>
          </span>
        </div>
      </div>
      <button key={`r${take}`} type="button" className="se-again" onClick={() => setTake((n) => n + 1)}>
        Seal it again
      </button>
    </div>
  );
}

/** A postage stamp with perforated edges. */
export function Stamp({ mood, className = "" }: { mood: Mood; className?: string }) {
  return (
    <span className={`stamp stamp-${mood} ${className}`} aria-hidden="true">
      <span className="stamp-face">
        {mood === "wish" ? (
          <svg viewBox="0 0 40 40">
            <path d="M20 33 C8 25 4 18 7 12 C10 6 17 7 20 12 C23 7 30 6 33 12 C36 18 32 25 20 33Z" />
          </svg>
        ) : (
          <svg viewBox="0 0 40 40">
            <path d="M20 6 C11 6 7 12 7 19 C7 24 10 27 13 28 L13 33 L27 33 L27 28 C30 27 33 24 33 19 C33 12 29 6 20 6Z M14 17 a3.4 3.4 0 1 0 0.01 0Z M26 17 a3.4 3.4 0 1 0 0.01 0Z M18 25 L20 22 L22 25Z" fillRule="evenodd" />
          </svg>
        )}
      </span>
    </span>
  );
}

/** Fixed little stars (Wish) or embers (Dread) scattered over the hero band. */
const SPARKS = [
  [6, 18, 1],
  [12, 64, 0.7],
  [19, 34, 0.5],
  [24, 82, 1],
  [31, 12, 0.6],
  [36, 58, 0.8],
  [41, 90, 0.5],
  [58, 8, 0.7],
  [63, 88, 0.9],
  [69, 30, 0.5],
  [74, 70, 1],
  [80, 14, 0.6],
  [86, 50, 0.8],
  [91, 84, 0.5],
  [95, 26, 1],
  [47, 4, 0.5],
  [53, 94, 0.6],
] as const;
export function Sparks({ mood }: { mood: Mood }) {
  return (
    <svg className={`sparks sparks-${mood}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {SPARKS.map(([x, y, s], i) =>
        mood === "wish" ? (
          <path
            key={i}
            className="spark"
            style={{ ["--i" as string]: i }}
            transform={`translate(${x} ${y}) scale(${s * 0.9} ${s * 1.6})`}
            d="M0 -1.6 C0.2 -0.4 0.4 -0.2 1.6 0 C0.4 0.2 0.2 0.4 0 1.6 C-0.2 0.4 -0.4 0.2 -1.6 0 C-0.4 -0.2 -0.2 -0.4 0 -1.6Z"
          />
        ) : (
          <circle key={i} className="spark" style={{ ["--i" as string]: i }} cx={x} cy={y} r={s * 0.45} />
        ),
      )}
    </svg>
  );
}

/** Line icons for the occasion chips. Same outline in both moods. */
export function OccasionIcon({ id }: { id: OccasionId }) {
  const p = {
    birthday: "M5 21h14M6 21v-7h12v7M8 14v-3h8v3M12 11V8M12 8c-1.2-1-1.2-2.6 0-4 1.2 1.4 1.2 3 0 4Z",
    anniversary: "M9 14a4.5 4.5 0 1 0 0.01 0M15 14a4.5 4.5 0 1 0 0.01 0M10 5l2-2 2 2-2 2Z",
    graduation: "M2 9l10-5 10 5-10 5Z M6 11v5c3 2 9 2 12 0v-5M22 9v6",
    ceremony: "M8 3h8l-1 7a3 3 0 0 1-6 0Z M12 13v6M8 21h8",
    "job-offer": "M4 8h16v11H4Z M9 8V5h6v3M4 13h16",
    halloween: "M12 7c-5 0-8 3-8 7s3 6 8 6 8-2 8-6-3-7-8-7Z M12 7V4l2-1M9 12l1 1M15 12l-1 1M9 16c2 1 4 1 6 0",
    custom: "M12 3l2.2 5.6L20 9l-4.4 3.8L17 19l-5-3.2L7 19l1.4-6.2L4 9l5.8-.4Z",
  }[id];
  return (
    <svg className="oc-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={p} />
    </svg>
  );
}

/** The illustration for one How it works step. Built from the same pieces as the real Creator. */
export function StepArt({ mood, index }: { mood: Mood; index: number }) {
  const dread = mood === "dread";
  return (
    <div className={`sa sa-${mood}`} data-step={index} aria-hidden={index === 3 ? undefined : true}>
      {index === 0 && (
        <div className="sa-write">
          <div className="sa-field">
            <span className="sa-label">To</span>
            <span className="sa-value">Mia</span>
          </div>
          <div className="sa-field sa-field-tall">
            <span className="sa-label">Your message</span>
            <span className="sa-value sa-typing">{dread ? "Happy birthday, Mia! Nothing to fear here." : "Happy birthday, Mia! Thirty looks good on you."}</span>
          </div>
        </div>
      )}
      {index === 1 && (
        <div className="sa-clip">
          <div className="sa-phone">
            <span className="sa-phone-glow" />
            <span className="sa-play" />
          </div>
          <div className="sa-chips">
            <span className="sa-chip sa-on">Built-in</span>
            <span className="sa-chip">Upload my own</span>
          </div>
          <span className="sa-meter">
            <i />
            {dread ? "Scare checked: safe level" : "Sound checked"}
          </span>
        </div>
      )}
      {index === 2 && (
        <div className="sa-preview">
          <div className="sa-phone sa-phone-wide">
            <span className="sa-phone-glow" />
            <span className="sa-caption">{dread ? "Happy birthday, Mia!" : "Happy birthday, Mia!"}</span>
            <span className="sa-progress">
              <i />
            </span>
          </div>
          <span className="sa-pill">Private preview</span>
        </div>
      )}
      {index === 3 && <SealAndSend mood={mood} />}
    </div>
  );
}
