import { describe, expect, it } from "vitest";
import { timedDuration, timedDurationMs } from "@/lib/cards/duration";
import { LIMITS, RITUAL } from "@/lib/config";
import { manifest, templateFor } from "@/lib/templates";

describe("Timed_Duration with the ritual (Req 6.1, 31.5, 41.18)", () => {
  it("Wish: the greeting plus the reward", () => {
    expect(timedDurationMs({ mood: "wish", occasion: "halloween", greetingMs: 9010, kind: "video" })).toBe(9010 + RITUAL.rewardMs);
    expect(timedDurationMs({ mood: "wish", occasion: "christmas", greetingMs: 6000, kind: "card" })).toBe(6000 + RITUAL.rewardMs);
  });

  it("Wish ignores any scare value", () => {
    expect(timedDurationMs({ mood: "wish", occasion: "halloween", greetingMs: 6000, scareMs: 9999, kind: "card" })).toBe(6000 + RITUAL.rewardMs);
  });

  it("Dread video: the greeting, the fake-out, the scare and the cut", () => {
    const parts = timedDuration({ mood: "dread", occasion: "christmas", greetingMs: 9010, scareMs: 4018, kind: "video" });
    expect(parts).toEqual({ greetingMs: 9010, ritualMs: RITUAL.fakeoutMs, scareMs: 4018 + LIMITS.transitionAddedMs, totalMs: 9010 + RITUAL.fakeoutMs + 4018 + LIMITS.transitionAddedMs });
  });

  it("Dread animated card: the transition is the scare, with no added cut", () => {
    // The worked example of the design: 6000 + 1500 + 6000 = 13.5 s.
    expect(timedDurationMs({ mood: "dread", occasion: "christmas", greetingMs: 6000, scareMs: 6000, kind: "card" })).toBe(6000 + RITUAL.fakeoutMs + 6000);
  });

  it("the ritual follows the occasion: removed occasions use the Halloween knock", () => {
    for (const occasion of ["congrats", "custom", "anniversary", "birthday", ""]) {
      expect(timedDuration({ mood: "dread", occasion, greetingMs: 1000, scareMs: 1000, kind: "video" }).ritualMs).toBe(RITUAL.fakeoutMs);
      expect(timedDuration({ mood: "wish", occasion, greetingMs: 1000, kind: "video" }).ritualMs).toBe(RITUAL.rewardMs);
    }
  });

  it("every bundled Template fits the 30 s budget with its ritual", () => {
    for (const t of manifest.templates) {
      const input =
        t.kind === "card"
          ? { mood: t.mood, occasion: t.occasion, greetingMs: t.card.durationMs, scareMs: t.card.transitionMs, kind: "card" as const }
          : { mood: t.mood, occasion: t.occasion, greetingMs: t.greeting.durationMs, scareMs: t.scare?.durationMs ?? 0, kind: "video" as const };
      expect(timedDurationMs(input), t.id).toBeLessThanOrEqual(LIMITS.maxTimedDurationMs);
    }
  });

  it("every card Template letter is 6 s, and Halloween Dread is an animated card", () => {
    for (const t of manifest.templates) if (t.kind === "card") expect(t.card.durationMs, t.id).toBe(6000);
    const h = templateFor("halloween", "dread");
    expect(h.kind).toBe("card");
    if (h.kind === "card") expect(h.card).toMatchObject({ theme: "halloween", durationMs: 6000, transitionMs: 6000 });
  });
});
