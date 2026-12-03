import { isProduction } from "@/lib/config";
import { CartonReview } from "./CartonReview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carton box review | Wish & Dread", robots: { index: false } };

/**
 * Local review page for the carton box on the table (components/player/carton). Off in production.
 *   /dev/carton?theme=christmas&mood=wish&stage=closed&light=0.55
 *   /dev/carton?theme=halloween&mood=dread&stage=back
 *   &ui=0 hides the controls (for screenshots), &reduced=1 for reduced motion,
 *   &auto=1 follows onStageDone like the Player (jolt -> back, front -> lettered -> letterDrop -> head -> burst)
 */
export default async function CartonReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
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
    <CartonReview
      theme={q.theme === "halloween" ? "halloween" : "christmas"}
      mood={q.mood === "dread" ? "dread" : "wish"}
      stage={q.stage}
      light={q.light !== undefined && Number.isFinite(light) ? light : null}
      ui={q.ui !== "0"}
      reduced={q.reduced === "1"}
      auto={q.auto === "1"}
    />
  );
}
