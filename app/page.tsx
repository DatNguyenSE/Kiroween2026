import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { WaxSeal } from "@/components/decor";
import { isDemoEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function Home() {
  const demo = isDemoEnabled();
  return (
    <div className="shell">
      <TopBar />
      <main id="main">
        <section className="hero">
          <div>
            <h1>
              Wish <span className="amp">&amp;</span> Dread
            </h1>
            <p className="tagline">A little wish. A little terror.</p>
            <p>
              Turn a birthday, anniversary, graduation, job offer, or any celebration into a sealed letter. It opens as a sweet greeting,
              cuts to a quick stylized jumpscare, then ends with the heartfelt message you wrote. No account needed.
            </p>
            <div className="cta-row">
              <Link className="btn btn-primary" href="/create">
                Create a card
              </Link>
              {demo && (
                <Link className="btn btn-ghost" href="/demo">
                  Open the judge demo
                </Link>
              )}
            </div>
          </div>
          <div style={{ display: "grid", placeItems: "center" }}>
            <div className="envelope parchment" style={{ width: "min(80vw, 360px)" }}>
              <div className="flap" />
              <WaxSeal className="wax-seal" />
            </div>
          </div>
        </section>
        <ol className="steps" aria-label="How it works">
          <li>
            <strong>1. Write</strong>Pick the occasion, the opening line, and the sincere message.
          </li>
          <li>
            <strong>2. Choose clips</strong>Use the built-in pair or upload your own greeting and scare.
          </li>
          <li>
            <strong>3. Style</strong>Drag the text onto the video and pick a font and color.
          </li>
          <li>
            <strong>4. Seal &amp; send</strong>Copy the private link or email it. It lasts 7 days.
          </li>
        </ol>
      </main>
    </div>
  );
}
