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

/**
 * A holly sprig for the Christmas card: two veined leaves and three berries. Wish: glossy green and red.
 * Dread: the same sprig, withered black, with one berry bleeding (landing.css `.sc-holly`).
 */
function Holly() {
  return (
    <svg className="sc-holly" viewBox="0 0 120 60" aria-hidden="true">
      <path
        className="sc-holly-leaf"
        d="M58 34 C50 30 46 22 38 22 C40 18 36 14 30 15 C31 10 25 7 20 9 C20 4 13 2 8 5 C14 9 13 15 18 18 C14 21 16 27 22 27 C21 32 27 35 32 33 C33 38 40 40 44 37 C48 40 54 38 58 34Z"
      />
      <path
        className="sc-holly-leaf"
        d="M62 34 C70 30 74 22 82 22 C80 18 84 14 90 15 C89 10 95 7 100 9 C100 4 107 2 112 5 C106 9 107 15 102 18 C106 21 104 27 98 27 C99 32 93 35 88 33 C87 38 80 40 76 37 C72 40 66 38 62 34Z"
      />
      <path className="sc-holly-vein" d="M58 33 C44 26 26 16 10 6 M62 33 C76 26 94 16 110 6" />
      <circle className="sc-holly-berry" cx="53" cy="38" r="6.5" />
      <circle className="sc-holly-berry" cx="67" cy="38" r="6.5" />
      <circle className="sc-holly-berry" cx="60" cy="29" r="6.5" />
      <circle className="sc-holly-shine" cx="51" cy="36" r="1.8" />
      <circle className="sc-holly-shine" cx="65" cy="36" r="1.8" />
      <circle className="sc-holly-shine" cx="58" cy="27" r="1.8" />
      <path className="sc-holly-drip" d="M66 43 C66 48 65 52 66.5 57 C68 52 67.5 48 68 43Z" />
    </svg>
  );
}

/** A greeting card face. `theme` picks paper and ink for Wish; every Dread card is the haunted letter. */
export function ShowCard({
  mood,
  theme,
  text,
  className = "",
  deco,
}: {
  mood: Mood;
  theme: string;
  text: CardText;
  className?: string;
  /** An ornament drawn on the card, in the costume of the mood. */
  deco?: "holly";
}) {
  return (
    <div className={`sc sc-${mood} sc-${theme} ${className}`} aria-hidden="true">
      {theme === "xmas" && mood === "wish" && <span className="sc-snow" />}
      {deco === "holly" && <Holly />}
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

/** Line icons for the occasion chips. Same outline in both moods. */
export function OccasionIcon({ id }: { id: OccasionId }) {
  const paths: Record<OccasionId, string> = {
    christmas: "M12 3l4 6h-2.5l3.5 5h-3l3 5H7l3-5H7l3.5-5H8Z M12 19v2",
    halloween: "M12 7c-5 0-8 3-8 7s3 6 8 6 8-2 8-6-3-7-8-7Z M12 7V4l2-1M9 12l1 1M15 12l-1 1M9 16c2 1 4 1 6 0",
  };
  return (
    <svg className="oc-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[id]} />
    </svg>
  );
}
