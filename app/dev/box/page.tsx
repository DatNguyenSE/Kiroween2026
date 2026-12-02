import { isProduction } from "@/lib/config";
import { BoxReview } from "./BoxReview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gift box review | Wish & Dread", robots: { index: false } };

/**
 * Local review page for the gift box (components/player/box/GiftBox.tsx), on the warm street-light tone the
 * Player will use. Off in production.
 *   /dev/box?theme=christmas&mood=wish
 *   /dev/box?theme=halloween&mood=dread&stage=board&misses=2
 *   add &ui=0 to hide the review controls (for screenshots), &reduced=1 for reduced motion
 */
export default async function BoxReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  const q = await searchParams;
  return (
    <BoxReview
      theme={q.theme === "halloween" || q.theme === "congrats" ? q.theme : "christmas"}
      mood={q.mood === "dread" ? "dread" : "wish"}
      stage={q.stage}
      misses={Number(q.misses) || 0}
      ui={q.ui !== "0"}
      reduced={q.reduced === "1"}
    />
  );
}
