import { isProduction } from "@/lib/config";
import { ghostTwin } from "@/lib/cards/ghost";
import { ScareReview } from "./ScareReview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scare review | Wish & Dread", robots: { index: false } };

/**
 * Local review page for the ImpactOverlay and the scare sounds. Off in production.
 *   /dev/scare   buttons scare-play-wrong and scare-play-easy
 */
export default function ScareReviewPage() {
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  return <ScareReview recipientName="Mia" ghostText={ghostTwin("Merry Christmas, Mia!", "christmas", "Mia")} />;
}
