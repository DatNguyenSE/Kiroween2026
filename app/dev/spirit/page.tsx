import { isProduction } from "@/lib/config";
import { SpiritReview } from "./SpiritReview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Spirit board review | Wish & Dread", robots: { index: false } };

/**
 * Local review page for the spirit board alone (rituals-contract.md, "Spirit board sprint"). Off in
 * production.
 *   /dev/spirit            word MIA
 *   /dev/spirit?reduced=1  reduced motion forced on
 *   /dev/spirit?variant=lid  the board burned into a gift box lid, in a 4:5 panel
 *   /dev/spirit?variant=lid&aspect=1  the same in a square panel (aspect = width / height, 0.75 to 1)
 *   /dev/spirit?lives=1    the old one-strike board
 *   /dev/spirit?entry=after-demon&word=POD  the lying demon spells DOP, then the recipient enters 3 letters
 *   /dev/spirit?entry=spell&word=POD  no demon: the recipient spells 3 letters, unjudged, against gentle pulls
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
  const lives = Math.max(1, Math.min(9, Number.parseInt(q.lives ?? "3", 10) || 3));
  const aspect = Math.max(0.75, Math.min(1, Number.parseFloat(q.aspect ?? "0.8") || 0.8));
  return (
    <SpiritReview
      word={q.word ?? "MIA"}
      clue={q.clue ?? "Spell the name of the one who sent this."}
      forceReduced={q.reduced === "1"}
      initialVariant={q.variant === "lid" ? "lid" : "table"}
      lives={lives}
      aspect={aspect}
      entry={q.entry === "after-demon" || q.entry === "spell" ? q.entry : "free"}
    />
  );
}
