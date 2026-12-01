import { RITUAL } from "./config";

/**
 * The Ritual between the greeting and the ending (Requirement 41). Pure, so the server (publish
 * duration), the Creator meter, `check:templates` and the Player share one mapping.
 *
 * - unwrap: Christmas, tear the gift paper.
 * - knock: Halloween, knock on the door RITUAL.knocks times.
 * - popper: Congrats (and "Something else", which uses the Congrats theme), pull the popper string.
 */
export type RitualKind = "unwrap" | "knock" | "popper";

/** The ritual for an occasion theme, or null when the theme has none. */
export function ritualFor(theme: string): RitualKind | null {
  switch (theme) {
    case "christmas":
      return "unwrap";
    case "halloween":
      return "knock";
    case "congrats":
      return "popper";
    default:
      return null;
  }
}

/**
 * Fixed playback the ritual adds to the Timed_Duration: the Wish reward or the Dread fake-out.
 * The time the recipient takes to act is not counted; nothing plays while the ritual waits.
 */
export function ritualAddedMs(mood: "wish" | "dread", ritual: RitualKind | null): number {
  if (ritual === null) return 0;
  return mood === "wish" ? RITUAL.rewardMs : RITUAL.fakeoutMs;
}
