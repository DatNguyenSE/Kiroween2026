import { describe, expect, it } from "vitest";
import { RITUAL } from "@/lib/config";
import { ritualAddedMs, ritualFor, type RitualKind } from "@/lib/rituals";

describe("ritualFor: one ritual per occasion theme (Req 41)", () => {
  it("maps Christmas to unwrap, Halloween to knock and Congrats to popper", () => {
    expect(ritualFor("christmas")).toBe("unwrap");
    expect(ritualFor("halloween")).toBe("knock");
    expect(ritualFor("congrats")).toBe("popper");
  });

  it("returns null for every other theme, including retired occasions and object keys", () => {
    for (const theme of ["", "custom", "anniversary", "birthday", "Christmas", " halloween", "toString", "constructor", "__proto__"]) {
      expect(ritualFor(theme)).toBeNull();
    }
  });
});

describe("ritualAddedMs: fixed playback the ritual adds to the Timed_Duration", () => {
  const kinds: RitualKind[] = ["unwrap", "knock", "popper"];

  it("adds nothing without a ritual", () => {
    expect(ritualAddedMs("wish", null)).toBe(0);
    expect(ritualAddedMs("dread", null)).toBe(0);
  });

  it("adds the reward for Wish and the fake-out for Dread, for every ritual", () => {
    for (const kind of kinds) {
      expect(ritualAddedMs("wish", kind)).toBe(RITUAL.rewardMs);
      expect(ritualAddedMs("dread", kind)).toBe(RITUAL.fakeoutMs);
    }
  });

  it("uses the contract values", () => {
    expect(RITUAL).toMatchObject({ hintAfterMs: 4000, rewardMs: 2500, fakeoutMs: 1500, knocks: 3, dragThresholdPx: 90 });
  });
});
