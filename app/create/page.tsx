import type { Metadata } from "next";
import { Creator } from "@/components/creator/Creator";
import { TopBar } from "@/components/TopBar";
import { manifest } from "@/lib/templates";

export const metadata: Metadata = {
  title: "Create a card | Wish & Dread",
  description: "Make a personal greeting with a little terror inside. No account needed.",
};

export default function CreatePage() {
  return (
    <div className="shell">
      <TopBar />
      <main id="main">
        <div className="page-head">
          <h1 style={{ fontFamily: "var(--font-horror)", fontWeight: 400, fontSize: "clamp(26px, 6vw, 40px)", margin: "0 0 4px" }}>Seal a letter</h1>
          <p className="tagline" style={{ fontSize: 20 }}>
            A little wish. A little terror.
          </p>
        </div>
        <Creator template={manifest.templates[0]} />
      </main>
    </div>
  );
}
