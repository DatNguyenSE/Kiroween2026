import type { Metadata } from "next";
import { RecipientPlayer } from "@/components/player/RecipientPlayer";
import { lookupCard, toPlayable } from "@/lib/cards/service";

export const dynamic = "force-dynamic";

// Twist-free and name-free social preview (Requirement 8.2, 15.2).
export const metadata: Metadata = {
  title: "You have a sealed letter | Wish & Dread",
  description: "A personal greeting from Wish & Dread. Open it when you have a quiet minute.",
  robots: { index: false, follow: false },
  openGraph: { title: "You have a sealed letter", description: "A personal greeting from Wish & Dread." },
};

/**
 * Recipient view. A read-only lookup on every load, so each visit starts at a
 * fresh sealed letter and link scanners never consume the card (8.8, 8.9).
 */
export default async function CardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await lookupCard(token);
  if (r.state === "expired") {
    return (
      <main id="main" className="center-page" data-testid="expired">
        <div>
          <h1>This surprise has expired</h1>
          <p>Letters from Wish &amp; Dread stay sealed for 7 days.</p>
        </div>
      </main>
    );
  }
  if (r.state === "not_found") {
    return (
      <main id="main" className="center-page" data-testid="not-found">
        <div>
          <h1>We could not find this letter</h1>
          <p>Check that you copied the whole link.</p>
        </div>
      </main>
    );
  }
  const card = await toPlayable(r.card);
  return (
    <main id="main" className="shell">
      <RecipientPlayer card={card} />
    </main>
  );
}
