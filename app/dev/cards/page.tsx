import Link from "next/link";
import { RecipientPlayer } from "@/components/player/RecipientPlayer";
import type { Mood, OccasionId } from "@/lib/cards/types";
import { isProduction } from "@/lib/config";
import { sampleCard } from "@/lib/sample-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "Card review | Wish & Dread", robots: { index: false } };

const OCCASIONS: OccasionId[] = ["christmas", "halloween", "congrats"];
const MOODS: Mood[] = ["wish", "dread"];

/**
 * Local review page: every bundled Template through the shared Player, with sample text, so the team and
 * the UI review agent can see each flow without publishing a card. Off in production.
 *   /dev/cards?occasion=christmas&mood=dread
 */
export default async function CardReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  const q = await searchParams;
  const occasion = OCCASIONS.find((o) => o === q.occasion) ?? "christmas";
  const mood = MOODS.find((m) => m === q.mood) ?? "dread";
  const card = sampleCard(occasion, mood, { recipientName: "Mia", senderName: "Alex" });
  return (
    <div className="shell">
      <nav aria-label="Review cards" style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", padding: "8px 0" }}>
        {OCCASIONS.flatMap((o) =>
          MOODS.map((m) => (
            <Link key={`${o}-${m}`} className="btn btn-ghost btn-small" href={`/dev/cards?occasion=${o}&mood=${m}`} aria-current={o === occasion && m === mood ? "page" : undefined}>
              {o} {m}
            </Link>
          )),
        )}
      </nav>
      <main id="main">
        {/* key: a fresh Player for every combination. */}
        <RecipientPlayer key={`${occasion}-${mood}`} card={card} mode="demo" />
      </main>
    </div>
  );
}
