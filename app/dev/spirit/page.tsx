import { isProduction } from "@/lib/config";
import { SpiritReview } from "./SpiritReview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Spirit board review | Wish & Dread", robots: { index: false } };

/**
 * Local review page for the spirit board alone (rituals-contract.md, "Spirit board sprint"). Off in
 * production.
 *   /dev/spirit            word MIA
 *   /dev/spirit?reduced=1  reduced motion forced on
 */
export default async function SpiritReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  const q = await searchParams;
  return <SpiritReview word={q.word ?? "MIA"} clue={q.clue ?? "Spell the name of the one who sent this."} forceReduced={q.reduced === "1"} />;
}
