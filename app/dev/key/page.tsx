import { isProduction } from "@/lib/config";
import { KeyReview } from "./KeyReview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Key review | Wish & Dread", robots: { index: false } };

/**
 * Local review page for the KeyModal. Off in production.
 *   /dev/key?state=locked|unlocked&length=4   optional &reduced=1 &theme=halloween
 */
export default async function KeyReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; length?: string; reduced?: string; theme?: string }>;
}) {
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  const q = await searchParams;
  const state = q.state === "unlocked" ? "unlocked" : "locked";
  const n = Number.parseInt(q.length ?? "", 10);
  const length = Number.isFinite(n) ? Math.min(12, Math.max(3, n)) : 4;
  return <KeyReview initialState={state} length={length} reduced={q.reduced === "1"} theme={q.theme === "halloween" ? "halloween" : "christmas"} />;
}
