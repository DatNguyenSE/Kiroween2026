import type { Mood } from "@/lib/cards/types";
import { isProduction } from "@/lib/config";
import type { RitualKind } from "@/lib/rituals";
import { RitualReview } from "./RitualReview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ritual review | Wish & Dread", robots: { index: false } };

/**
 * Local review page for one Ritual on its own. Off in production.
 *   /dev/rituals?kind=unwrap&mood=dread
 */
export default async function RitualReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  const q = await searchParams;
  const kind: RitualKind = q.kind === "knock" || q.kind === "popper" ? q.kind : "unwrap";
  const mood: Mood = q.mood === "wish" ? "wish" : "dread";
  return <RitualReview initialKind={kind} initialMood={mood} />;
}
