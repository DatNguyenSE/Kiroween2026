import type { Metadata } from "next";
import { RecipientPlayer } from "@/components/player/RecipientPlayer";
import { TopBar } from "@/components/TopBar";
import { isDemoEnabled } from "@/lib/config";
import { demoCard } from "@/lib/demo";
import { recordDemoView } from "@/lib/demo-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Judge demo | Wish & Dread",
  description: "A sample sealed letter made with Wish & Dread.",
};

/** Public judge demo, switched off by DEMO_ENABLED=false (Requirement 18). */
export default async function DemoPage() {
  if (!isDemoEnabled()) {
    return (
      <div className="shell">
        <TopBar minimal />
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
      <TopBar minimal />
      <main id="main">
        <p className="hint" style={{ textAlign: "center", margin: "0 0 4px" }}>
          Judge demo: a sample anniversary letter from Alex to Sam, made with the built-in clips.
        </p>
        <RecipientPlayer card={demoCard()} mode="demo" />
      </main>
    </div>
  );
}
