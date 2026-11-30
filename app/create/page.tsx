import type { Metadata } from "next";
import Link from "next/link";
import { Creator } from "@/components/creator/Creator";
import { CornerWeb } from "@/components/creator/CornerWeb";
import "@/components/creator/creator.css";
import { moodFromQuery, occasionFromQuery } from "@/lib/cards/types";
import { manifest } from "@/lib/templates";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create a card | Wish & Dread",
  description: "Make a personal greeting for any celebration. No account needed.",
};

/**
 * The Creator in the Sender's mood (Requirement 31). `/create` is Wish; `/create?mood=dread` is Dread,
 * reached by pulling the spider on the home page. There is no switch here: the mood changes only by
 * going back to `/` (31.1).
 */
export default async function CreatePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const mood = moodFromQuery(query.mood);
  const occasion = occasionFromQuery(query.occasion);
  const wish = mood === "wish";
  return (
    <div className="cr" data-mood={mood}>
      {!wish && <CornerWeb />}
      <div className="shell">
        <header className="cr-top">
          <Link href="/" className="cr-logo" aria-label={wish ? "Wish, home" : "Wish and Dread, home"}>
            {wish ? (
              "Wish"
            ) : (
              <>
                Wish <span>&amp; Dread</span>
              </>
            )}
          </Link>
        </header>
        <main id="main">
          <div className="cr-head">
            <div>
              <h1 className="cr-title">{wish ? "Write your card" : "Plan the scare"}</h1>
              <p className="cr-lede">
                {wish
                  ? "Add your words and a clip. You can preview everything before you send it."
                  : "It starts sweet and ends sincere. The jump in the middle is up to you."}
              </p>
            </div>
            {wish ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="cr-sticker" src="/mood/wish/balloon.webp" alt="" aria-hidden="true" width={120} height={120} />
            ) : (
              <span className="cr-sticker cr-tint" style={{ ["--src" as string]: "url(/mood/dread/ghost.webp)" }} aria-hidden="true" />
            )}
          </div>
          <Creator template={manifest.templates[0]} mood={mood} initialOccasion={occasion} />
        </main>
      </div>
    </div>
  );
}
