import { describe, expect, it } from "vitest";
import { initialPlayerState, playerReducer, playerStateFor, scenePlaysMedia, type PlayerEvent, type PlayerState } from "@/components/player/player-machine";

const run = (events: PlayerEvent["type"][], from: PlayerState = initialPlayerState) =>
  events.reduce((s, type) => playerReducer(s, { type } as PlayerEvent), from);

describe("player state machine (Req 5, 8, 9)", () => {
  it("starts sealed and silent, and plays nothing before Open Letter", () => {
    expect(initialPlayerState.scene).toBe("sealed");
    expect(initialPlayerState.soundOn).toBe(false);
    expect(scenePlaysMedia("sealed")).toBeNull();
    // Clip events before opening are ignored.
    expect(run(["GREETING_ENDED", "SCARE_ENDED", "MEDIA_ERROR"]).scene).toBe("sealed");
  });

  it("runs sealed -> greeting -> transition -> jumpscare -> final", () => {
    let s = run(["OPEN"]);
    expect(s.scene).toBe("greeting");
    s = run(["TRANSITION_START"], s);
    expect(s.transitioning).toBe(true);
    s = run(["GREETING_ENDED"], s);
    expect(s.scene).toBe("jumpscare");
    expect(s.transitioning).toBe(false);
    s = run(["SCARE_ENDED"], s);
    expect(s.scene).toBe("final");
    // The final card is untimed: no event moves it on.
    expect(run(["GREETING_ENDED", "SCARE_ENDED", "SKIP", "TRANSITION_START"], s).scene).toBe("final");
  });

  it("Skip goes straight to the final card from any playing scene", () => {
    expect(run(["OPEN", "SKIP"]).scene).toBe("final");
    expect(run(["OPEN", "GREETING_ENDED", "SKIP"]).scene).toBe("final");
  });

  it("media errors offer continue and read-message", () => {
    const err = run(["OPEN", "MEDIA_ERROR"]);
    expect(err.scene).toBe("error");
    expect(err.errorKind).toBe("media");
    expect(run(["READ_MESSAGE"], err).scene).toBe("final");
    // A broken greeting is skipped, not retried forever.
    expect(run(["CONTINUE"], err).scene).toBe("jumpscare");
    expect(run(["OPEN", "GREETING_ENDED", "MEDIA_ERROR", "CONTINUE"]).scene).toBe("final");
  });

  it("blocked playback resumes the same scene on Continue", () => {
    const b = run(["OPEN", "GREETING_ENDED", "PLAY_BLOCKED"]);
    expect(b.errorKind).toBe("blocked");
    expect(run(["CONTINUE"], b).scene).toBe("jumpscare");
  });

  it("the Open Letter tap turns sound on, and mute and sound on toggle without changing the scene (Req 39.1)", () => {
    const s = run(["OPEN"]);
    expect(s.soundOn).toBe(true);
    const m = run(["MUTE"], s);
    expect(m.soundOn).toBe(false);
    expect(m.scene).toBe("greeting");
    expect(run(["SOUND_ON"], m).soundOn).toBe(true);
  });

  it("jumpscare preview opens at the cut", () => {
    expect(run(["OPEN_AT_SCARE"]).scene).toBe("jumpscare");
  });
});

describe("Wish cards have no jumpscare (Req 32.3)", () => {
  const wish = playerStateFor(false);
  it("goes from the greeting straight to the final card", () => {
    const s = run(["OPEN", "TRANSITION_START", "GREETING_ENDED"], wish);
    expect(s.scene).toBe("final");
    expect(s.transitioning).toBe(false);
  });
  it("never opens at the cut, even from a jumpscare preview", () => {
    expect(run(["OPEN_AT_SCARE"], wish).scene).toBe("sealed");
  });
  it("a broken greeting continues to the final card", () => {
    expect(run(["OPEN", "MEDIA_ERROR", "CONTINUE"], wish).scene).toBe("final");
  });
  it("reset keeps the mood", () => {
    expect(run(["OPEN", "SKIP", "RESET"], wish)).toMatchObject({ scene: "sealed", hasScare: false });
  });
});
describe("animated cards (Req 36)", () => {
  const dread = playerStateFor(true, "card");
  const wish = playerStateFor(false, "card");
  it("open the card with sound, then end on the final card", () => {
    const s = run(["OPEN"], dread);
    expect(s).toMatchObject({ scene: "card", cardFrom: "start", soundOn: true });
    expect(scenePlaysMedia("card")).toBe("card");
    expect(run(["CARD_ENDED"], s).scene).toBe("final");
    expect(run(["OPEN", "CARD_ENDED"], wish).scene).toBe("final");
  });
  it("ignore video events, and Skip goes to the final card", () => {
    const s = run(["OPEN", "GREETING_ENDED", "SCARE_ENDED", "MEDIA_ERROR"], dread);
    expect(s.scene).toBe("card");
    expect(run(["SKIP"], s).scene).toBe("final");
  });
  it("the jumpscare preview starts the Dread card at the burn, and a Wish card has none", () => {
    expect(run(["OPEN_AT_SCARE"], dread)).toMatchObject({ scene: "card", cardFrom: "scare" });
    expect(run(["OPEN_AT_SCARE"], wish).scene).toBe("sealed");
  });
  it("reset keeps the kind", () => {
    expect(run(["OPEN", "SKIP", "RESET"], dread)).toMatchObject({ scene: "sealed", kind: "card" });
  });
});