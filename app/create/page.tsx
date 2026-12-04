import type { Metadata } from "next";
import Link from "next/link";
import { Creator } from "@/components/creator/Creator";
import { CornerWeb } from "@/components/creator/CornerWeb";
import "@/components/creator/creator.css";
import { moodFromQuery, occasionFromQuery } from "@/lib/cards/types";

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
          <Link href="/" className="cr-logo" aria-label={wish ? "Wish, home" : "Wish & Dread, home"}>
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
                  ? "Write the card and the message inside the box. Preview it privately, then seal it."
                  : "It starts sweet and ends sincere. The jump in the middle is up to you."}
              </p>
            </div>
            {/* Dread has no sticker here: the ghost that carries the step panel is its picture. */}
            {wish && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="cr-sticker" src="/mood/wish/balloon.webp" alt="" aria-hidden="true" width={120} height={120} />
            )}
          </div>
          <Creator mood={mood} initialOccasion={occasion} />
        </main>
      </div>
    </div>
  );
}
