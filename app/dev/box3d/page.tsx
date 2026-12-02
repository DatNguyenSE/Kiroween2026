import { isProduction } from "@/lib/config";
import { Box3DReview } from "./Box3DReview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Wooden box review | Wish & Dread", robots: { index: false } };

/**
 * Local review page for the wooden box on the candlelit table (components/player/box3d). Off in production.
 *   /dev/box3d?theme=christmas&mood=wish&stage=closed&light=0.55
 *   /dev/box3d?theme=halloween&mood=dread&stage=locked
 *   add &ui=0 to hide the review controls (for screenshots), &reduced=1 for reduced motion
 */
export default async function Box3DReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  const q = await searchParams;
  const light = Number(q.light);
  return (
    <Box3DReview
      theme={q.theme === "halloween" || q.theme === "congrats" ? q.theme : "christmas"}
      mood={q.mood === "dread" ? "dread" : "wish"}
      stage={q.stage}
      light={Number.isFinite(light) && q.light !== undefined ? Math.max(0, Math.min(1, light)) : null}
      ui={q.ui !== "0"}
      reduced={q.reduced === "1"}
    />
  );
}
