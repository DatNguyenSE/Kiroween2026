import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TEXT_LIMITS } from "@/lib/config";
import { suggestText } from "@/lib/cards/defaults";
import { GHOST_CLOSERS, GHOST_TABLES, ghostTwin, type GhostTheme } from "@/lib/cards/ghost";
import type { Mood, OccasionId } from "@/lib/cards/types";

const LIMIT = TEXT_LIMITS.openingText;
const THEMES: GhostTheme[] = ["christmas", "halloween", "congrats"];
const OCCASION_THEME: [OccasionId, GhostTheme][] = [
  ["christmas", "christmas"],
  ["halloween", "halloween"],
  ["congrats", "congrats"],
  ["custom", "congrats"],
];

/** Words found in no table, exactly `len` characters long, ending in a letter. */
function neutral(len: number): string {
  let s = "";
  while (s.length < len) s += s ? " tock" : "Tick";
  return s.slice(0, len).replace(/\s$/, "k");
}

describe("ghostTwin: default opening texts (Requirement 42)", () => {
  for (const [occasion, theme] of OCCASION_THEME) {
    for (const mood of ["wish", "dread"] as Mood[]) {
      it(`twists the ${mood} ${occasion} default and keeps the name`, () => {
        const opening = suggestText(occasion, "Mia", "", mood).opening;
        const out = ghostTwin(opening, theme, "Mia");
        const closer = GHOST_CLOSERS[theme];
        expect(out).toContain("Mia");
        expect(out.endsWith(closer)).toBe(true);
        expect(out.length).toBeLessThanOrEqual(LIMIT);
        // A word changed, not only the closer.
        expect(out.slice(0, -closer.length).trimEnd()).not.toBe(opening);
      });
    }
  }

  it("turns today's default openings into their twins", () => {
    expect(ghostTwin("Merry Christmas, Mia!", "christmas", "Mia")).toBe("Buried Christmas, Mia! He knows where you sleep.");
    expect(ghostTwin("Happy Halloween, Mia!", "halloween", "Mia")).toBe("Hollow Halloween, Mia! The door was never locked.");
    expect(ghostTwin("Congratulations, Mia!", "congrats", "Mia")).toBe("Condolences, Mia! Enjoy it while it lasts.");
    expect(ghostTwin("Happy Housewarming, Mia!", "congrats", "Mia")).toBe("Hollow Housewarming, Mia! Enjoy it while it lasts.");
    expect(ghostTwin("Something special for Mia!", "congrats", "Mia")).toBe("Something final for Mia! Enjoy it while it lasts.");
  });

  it("twists the custom default with a custom occasion name", () => {
    const opening = suggestText("custom", "Mia", "Housewarming", "dread").opening;
    const out = ghostTwin(opening, "congrats", "Mia");
    expect(out).toContain("Housewarming");
    expect(out).toContain("Mia");
    expect(out.endsWith(GHOST_CLOSERS.congrats)).toBe(true);
  });
});

describe("ghostTwin: whole words and case", () => {
  it("keeps lowercase, Capitalized and UPPERCASE", () => {
    expect(ghostTwin("Merry Christmas!", "christmas", "")).toBe("Buried Christmas! He knows where you sleep.");
    expect(ghostTwin("merry christmas!", "christmas", "")).toBe("buried christmas! He knows where you sleep.");
    expect(ghostTwin("MERRY CHRISTMAS!", "christmas", "")).toBe("BURIED CHRISTMAS! He knows where you sleep.");
    expect(ghostTwin("Merry and merry and MERRY.", "christmas", "")).toBe("Buried and buried and BURIED. He knows where you sleep.");
    expect(ghostTwin("Happy HAPPY happy", "halloween", "")).toBe("Hollow HOLLOW hollow. The door was never locked.");
  });

  it("changes only whole words", () => {
    expect(ghostTwin("unhappy gloves at homes, homework", "christmas", "")).toBe(
      "unhappy gloves at homes, homework. He knows where you sleep.",
    );
  });

  it("handles possessives and multi-word entries", () => {
    expect(ghostTwin("Santa's sleigh", "christmas", "")).toBe("Something's hearse. He knows where you sleep.");
    expect(ghostTwin("Santa Claus is coming", "christmas", "")).toBe("Something is coming. He knows where you sleep.");
    expect(ghostTwin("Thinking of you!", "congrats", "")).toBe("Watching you! Enjoy it while it lasts.");
    expect(ghostTwin("Trick or treat!", "halloween", "")).toBe("Trick or trick! The door was never locked.");
  });

  it("keeps punctuation and spacing", () => {
    expect(ghostTwin("Happy, happy... joy!? (Love you) — see you  soon; always.", "christmas", "")).toBe(
      "Hollow, hollow... doom!? (Dread you) — watch you  tonight; never. He knows where you sleep.",
    );
    expect(ghostTwin("Best wishes,\nyour friend", "congrats", "")).toBe("Last curses,\nyour victim. Enjoy it while it lasts.");
  });
});

describe("ghostTwin: the recipient name is never changed", () => {
  it("keeps a name that is also a table word", () => {
    expect(ghostTwin("Merry Christmas, Merry!", "christmas", "Merry")).toBe("Buried Christmas, Merry! He knows where you sleep.");
    expect(ghostTwin("Happy holidays, Joy", "christmas", "Joy")).toBe("Hollow holidays, Joy. He knows where you sleep.");
    expect(ghostTwin("Joy's best year, Joy", "congrats", "Joy")).toBe("Joy's last night, Joy. Enjoy it while it lasts.");
  });

  it("keeps every word of a multi-word name, compared case-insensitively", () => {
    expect(ghostTwin("Hope you have fun, Hope Merry!", "christmas", "Hope Merry")).toBe(
      "Fear you have fear, Hope Merry! He knows where you sleep.",
    );
    expect(ghostTwin("Happy holidays, JOY", "christmas", "joy")).toBe("Hollow holidays, JOY. He knows where you sleep.");
    expect(ghostTwin("Sweet dreams, Sweet", "halloween", "  sweet  ")).toBe("Rotten nightmares, Sweet. The door was never locked.");
  });
});

describe("ghostTwin: empty input", () => {
  for (const theme of THEMES) {
    it(`returns the ${theme} closer alone`, () => {
      expect(ghostTwin("", theme, "Mia")).toBe(GHOST_CLOSERS[theme]);
      expect(ghostTwin("  \n\t ", theme, "Mia")).toBe(GHOST_CLOSERS[theme]);
    });
  }
});

describe("ghostTwin: the opening text limit", () => {
  it("builds neutral filler of the requested length", () => {
    expect(neutral(LIMIT)).toHaveLength(LIMIT);
    expect(ghostTwin(neutral(20), "christmas", "")).toBe(`${neutral(20)}. He knows where you sleep.`);
  });

  it("keeps the closer when it fits exactly and drops it one character later", () => {
    const closer = GHOST_CLOSERS.christmas;
    const k = LIMIT - "Hollow ".length - ". ".length - closer.length;
    const exact = ghostTwin(`Happy ${neutral(k)}`, "christmas", "");
    expect(exact).toBe(`Hollow ${neutral(k)}. ${closer}`);
    expect(exact).toHaveLength(LIMIT);

    const over = ghostTwin(`Happy ${neutral(k + 1)}`, "christmas", "");
    expect(over).toBe(`Hollow ${neutral(k + 1)}`);
    expect(over.length).toBeLessThanOrEqual(LIMIT);
  });

  it("ends with '... too late.' when nothing changed and the closer cannot fit", () => {
    const input = neutral(LIMIT);
    const out = ghostTwin(input, "halloween", "");
    expect(out.length).toBeLessThanOrEqual(LIMIT);
    expect(out.endsWith("... too late.")).toBe(true);
    expect(out.startsWith("Tick tock")).toBe(true);
    expect(out).not.toBe(input);
  });

  it("cuts a body that grew past the limit at a word boundary", () => {
    const input = Array.from({ length: 28 }, () => "dear").join(" ");
    expect(input.length).toBeLessThanOrEqual(LIMIT);
    const out = ghostTwin(input, "congrats", "");
    expect(out.length).toBeLessThanOrEqual(LIMIT);
    expect(out.startsWith("dearly departed dearly departed")).toBe(true);
    for (const word of out.split(" ")) expect(["dearly", "departed"]).toContain(word);
  });

  it("stays within the limit for input that is already too long", () => {
    for (const input of [neutral(LIMIT * 3), "a".repeat(LIMIT + 60), `${"Happy ".repeat(40)}Mia`]) {
      for (const theme of THEMES) {
        const out = ghostTwin(input, theme, "Mia");
        expect(out.length).toBeLessThanOrEqual(LIMIT);
        expect(out.length).toBeGreaterThan(0);
        expect(input.startsWith(out)).toBe(false);
      }
    }
  });
});

describe("ghostTwin: purity", () => {
  const samples = [
    "Merry Christmas, Mia!",
    "Happy Halloween, Mia!",
    "Congratulations, Mia!",
    "Something special for Mia!",
    "Tick tock",
    "!!!",
    "Mia",
    "I love you more every year. See you soon, friend!",
    neutral(LIMIT),
    neutral(LIMIT - 30),
  ];

  it("is deterministic", () => {
    for (const s of samples) for (const theme of THEMES) expect(ghostTwin(s, theme, "Mia")).toBe(ghostTwin(s, theme, "Mia"));
  });

  it("always returns non-empty text within the limit that differs from the input", () => {
    for (const s of samples) {
      for (const theme of THEMES) {
        for (const name of ["Mia", "", "Merry Joy"]) {
          const out = ghostTwin(s, theme, name);
          expect(out.length).toBeGreaterThan(0);
          expect(out.length).toBeLessThanOrEqual(LIMIT);
          expect(out).not.toBe(s);
        }
      }
    }
  });

  it("uses no randomness, clock, I/O, React or server-only code", () => {
    const source = readFileSync(path.resolve(__dirname, "../lib/cards/ghost.ts"), "utf8");
    expect(source).not.toMatch(/Math\.random|\bDate\b|server-only|from "react"|node:|process\./);
  });
});

describe("ghostTwin: tables", () => {
  const banned = /\b(wounds?|organs?|guts|entrails|intestines?|dismember\w*|severed|decapitat\w*|gore|flesh|corpses?)\b/i;

  it("has lowercase keys and stylized, changed values", () => {
    for (const table of Object.values(GHOST_TABLES)) {
      for (const [key, value] of Object.entries(table)) {
        expect(key).toBe(key.toLowerCase());
        expect(value.length).toBeGreaterThan(0);
        expect(value.toLowerCase()).not.toBe(key);
        expect(value).not.toMatch(banned);
      }
    }
    for (const closer of Object.values(GHOST_CLOSERS)) {
      expect(closer.length).toBeLessThanOrEqual(LIMIT);
      expect(closer).not.toMatch(banned);
    }
  });
});
