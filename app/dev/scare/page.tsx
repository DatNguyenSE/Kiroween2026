import { isProduction } from "@/lib/config";
import { ghostTwin } from "@/lib/cards/ghost";
import { ScareReview } from "./ScareReview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scare review | Wish & Dread", robots: { index: false } };

/**
 * Local review page for the ImpactOverlay and the scare sounds. Off in production.
 *   /dev/scare   buttons scare-play-wrong and scare-play-easy; optional ?name=the%20Kiroween%20judges
 */
export default async function ScareReviewPage({ searchParams }: { searchParams: Promise<{ name?: string }> }) {
  const { name: raw } = await searchParams;
  const name = typeof raw === "string" && raw.trim() ? raw.trim().slice(0, 40) : "Mia";
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  return <ScareReview recipientName={name} ghostText={ghostTwin(`Merry Christmas, ${name}!`, "christmas", name)} />;
}
