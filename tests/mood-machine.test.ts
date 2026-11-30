import { describe, expect, it } from "vitest";
import { initialMoodState, MOOD_COPY, MOODS, moodReducer, type MoodEvent, type MoodState } from "@/components/mood/mood-machine";

const run = (events: MoodEvent[], from: MoodState = initialMoodState()) => events.reduce(moodReducer, from);

describe("mood choice state machine (Req 30)", () => {
  it("starts on the choice with no mood picked", () => {
    const s = initialMoodState();
    expect(s.phase).toBe("choose");
    expect(s.mood).toBeNull();
  });

  it("choose -> spreading -> chosen for either card", () => {
    for (const mood of MOODS) {
      const spreading = run([{ type: "PICK", mood }]);
      expect(spreading).toMatchObject({ phase: "spreading", mood });
      expect(run([{ type: "SPREAD_DONE" }], spreading)).toMatchObject({ phase: "chosen", mood });
    }
  });

  it("only the first pick counts, so a double click cannot restart or flip the wash", () => {
    const s = run([
      { type: "PICK", mood: "dread" },
      { type: "PICK", mood: "wish" },
    ]);
    expect(s).toMatchObject({ phase: "spreading", mood: "dread" });
    expect(run([{ type: "SPREAD_DONE" }, { type: "PICK", mood: "wish" }], s)).toMatchObject({ phase: "chosen", mood: "dread" });
  });

  it("ignores SPREAD_DONE unless a wash is running", () => {
    expect(run([{ type: "SPREAD_DONE" }]).phase).toBe("choose");
    const chosen = run([{ type: "PICK", mood: "wish" }, { type: "SPREAD_DONE" }]);
    expect(run([{ type: "SPREAD_DONE" }], chosen)).toEqual(chosen);
  });

  it("reset returns to the choice, keeps the last mood for the fade-out, and allows another pick", () => {
    const chosen = run([{ type: "PICK", mood: "dread" }, { type: "SPREAD_DONE" }]);
    const again = run([{ type: "RESET" }], chosen);
    expect(again).toMatchObject({ phase: "choose", mood: "dread" });
    expect(run([{ type: "PICK", mood: "wish" }], again)).toMatchObject({ phase: "spreading", mood: "wish" });
  });

  it("instant mode (reduced motion) skips the spreading phase", () => {
    const s = initialMoodState(true);
    expect(run([{ type: "PICK", mood: "wish" }], s)).toMatchObject({ phase: "chosen", mood: "wish" });
  });

  it("switching to instant mid-spread finishes at once", () => {
    const spreading = run([{ type: "PICK", mood: "dread" }]);
    expect(run([{ type: "SET_INSTANT" }], spreading)).toMatchObject({ phase: "chosen", instant: true });
    expect(run([{ type: "SET_INSTANT" }]).phase).toBe("choose");
  });

  it("has distinct English copy for each card, about a mood and not about what comes next", () => {
    expect(MOOD_COPY.wish.name).not.toBe(MOOD_COPY.dread.name);
    expect(MOOD_COPY.wish.tagline).not.toBe(MOOD_COPY.dread.tagline);
    for (const m of MOODS) {
      expect(MOOD_COPY[m].announce).toMatch(/chosen/i);
      expect(`${MOOD_COPY[m].name} ${MOOD_COPY[m].tagline}`).not.toMatch(/scare|horror|fright|terror|warning/i);
    }
  });
});
