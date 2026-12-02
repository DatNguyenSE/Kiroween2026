import type { Metadata } from "next";
import { RecipientPlayer } from "@/components/player/RecipientPlayer";
import { TopBar } from "@/components/TopBar";
import { isDemoEnabled } from "@/lib/config";
import { demoCard } from "@/lib/demo";
import { recordDemoView } from "@/lib/demo-server";

export const dynamic = "force-dynamic";

// Twist-free, like every envelope (8.2, 8.11, 44.3).
export const metadata: Metadata = {
  title: "A letter for the Kiroween judges | Wish & Dread",
  description: "A thank-you letter for the Kiroween judges, made with Wish & Dread.",
  openGraph: {
    title: "A letter for the Kiroween judges",
    description: "A thank-you letter for the Kiroween judges, made with Wish & Dread.",
    type: "website",
  },
};

/** Public judge demo: the judges' letter (Requirement 44), switched off only by DEMO_ENABLED=false (Requirement 18). */
export default async function DemoPage() {
  if (!isDemoEnabled()) {
    return (
      <div className="shell">
        <TopBar minimal brand="wish" />
        <main id="main" className="center-page" data-testid="demo-off">
          <div>
            <h1>The demo is closed</h1>
            <p>The Wish &amp; Dread judge demo is not available right now.</p>
          </div>
        </main>
      </div>
    );
  }
  await recordDemoView();
  return (
    <div className="shell">
      <TopBar minimal brand="wish" />
      <main id="main">
        <p className="hint" style={{ textAlign: "center", margin: "0 0 4px" }}>
          A thank-you letter for the Kiroween judges. Open it when you are ready.
        </p>
        <RecipientPlayer card={demoCard()} mode="demo" />
      </main>
    </div>
  );
}
