import { isProduction } from "@/lib/config";
import { HandDev } from "./HandDev";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hand review | Wish & Dread", robots: { index: false } };

/** Local review page for the Hand_Scare (`/dev/hand`, `?at=2300` holds one moment). Off in production. */
export default async function HandReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  const at = Number((await searchParams).at);
  return <HandDev at={Number.isFinite(at) ? at : null} />;
}
