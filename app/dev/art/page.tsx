import type { CSSProperties, ReactNode } from "react";
import { ChristmasDarkLetter, ChristmasLetter, ChristmasScare } from "@/components/player/card-art";
import { HalloweenDarkLetter, HalloweenLetter, HalloweenScare } from "@/components/player/card-art-halloween";
import { CARD_AUTO_OVERLAY, suggestText } from "@/lib/cards/defaults";
import { ghostTwin } from "@/lib/cards/ghost";
import { isProduction } from "@/lib/config";
import "@/components/player/animated-card.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Card art review | Wish & Dread", robots: { index: false } };

type Theme = "christmas" | "halloween";
const THEMES: Theme[] = ["christmas", "halloween"];

/** A 9:16 stage like the Player's, drawn large. */
const stage: CSSProperties = {
  position: "relative",
  width: "100%",
  aspectRatio: "9 / 16",
  containerType: "inline-size",
  borderRadius: 14,
  overflow: "hidden",
  boxShadow: "0 20px 60px rgba(0, 0, 0, 0.6)",
};

function Piece({ title, background, children }: { title: string; background: string; children: ReactNode }) {
  return (
    <figure style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center", flex: "0 1 320px", minWidth: 0 }}>
      <div style={{ ...stage, background }}>{children}</div>
      <figcaption style={{ fontSize: 16 }}>{title}</figcaption>
    </figure>
  );
}

/** The words where the Auto Style puts them, so the art can be judged around real text. */
function Words({ theme, text, dark }: { theme: Theme; text: string; dark: boolean }) {
  // The Dread letter wears the Dread style until it burns; the Wish style is shown on the Wish letter row.
  const s = CARD_AUTO_OVERLAY[theme][dark ? "dread" : "wish"];
  return (
    <p
      style={{
        position: "absolute",
        left: `${s.x * 100}%`,
        top: `${s.y * 100}%`,
        transform: "translate(-50%, -50%)",
        width: "78%",
        margin: 0,
        textAlign: "center",
        fontFamily: "var(--font-letter)",
        // A fraction of the frame height, like StageText.
        fontSize: `${((s.size * 16) / 9) * 100}cqw`,
        lineHeight: 1.15,
        color: dark ? "#b3191f" : s.color,
        textShadow: dark ? "0 0 10px rgba(180, 20, 25, 0.45)" : "0 1px 0 rgba(255, 255, 255, 0.5)",
      }}
    >
      {text}
    </p>
  );
}

/**
 * Local review page for the Animated_Card drawings: the letter, the dark letter and the Card_Jumpscare of
 * both themes, side by side and large. Off in production.
 *   /dev/art
 */
export default function CardArtReviewPage() {
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  return (
    <div className="shell">
      <main id="main" style={{ display: "grid", gap: 40, padding: "16px 0 48px" }}>
        {THEMES.map((theme) => {
          const opening = suggestText(theme, "Mia", "", "dread").opening;
          const ghost = ghostTwin(opening, theme, "Mia");
          const bg = theme === "christmas" ? "radial-gradient(120% 80% at 50% 100%, #1d4a2c, #0f2a1b 60%, #08170f)" : "radial-gradient(120% 80% at 50% 100%, #3a2416, #161226 60%, #0a0914)";
          return (
            <section key={theme} aria-label={`${theme} art`} style={{ display: "flex", flexWrap: "wrap", gap: 24, justifyContent: "center" }} data-testid={`art-${theme}`}>
              <Piece title={`${theme}: letter`} background={bg}>
                {theme === "christmas" ? <ChristmasLetter /> : <HalloweenLetter />}
                <Words theme={theme} text={opening} dark={false} />
              </Piece>
              <Piece title={`${theme}: scare`} background="radial-gradient(circle at 50% 45%, rgba(40, 0, 0, 0.6), #000 70%)">
                <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
                  {/* .ac-scare-art runs the real lunge and ends at the real scale. */}
                  {theme === "christmas" ? <ChristmasScare /> : <HalloweenScare />}
                </div>
              </Piece>
              <Piece title={`${theme}: dark letter`} background="#050202">
                <div style={{ position: "absolute", inset: 0, filter: "brightness(1.25) drop-shadow(0 0 30px rgba(120, 10, 10, 0.35))" }}>
                  {theme === "christmas" ? <ChristmasDarkLetter /> : <HalloweenDarkLetter />}
                </div>
                <Words theme={theme} text={ghost} dark />
              </Piece>
            </section>
          );
        })}
      </main>
    </div>
  );
}
