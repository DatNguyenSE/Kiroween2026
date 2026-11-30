import { describe, expect, it } from "vitest";
import { initialPlayerState, playerReducer, scenePlaysMedia, type PlayerEvent, type PlayerState } from "@/components/player/player-machine";

const run = (events: PlayerEvent["type"][], from: PlayerState = initialPlayerState) =>
  events.reduce((s, type) => playerReducer(s, { type } as PlayerEvent), from);

describe("player state machine (Req 5, 8, 9)", () => {
  it("starts sealed, muted, and plays nothing before Open Letter", () => {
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

  it("sound toggles without changing the scene", () => {
    const s = run(["OPEN", "SOUND_ON"]);
    expect(s.soundOn).toBe(true);
    expect(run(["MUTE"], s).soundOn).toBe(false);
    expect(s.scene).toBe("greeting");
  });

  it("jumpscare preview opens at the cut", () => {
    expect(run(["OPEN_AT_SCARE"]).scene).toBe("jumpscare");
  });
});

describe("the recipient's card choice (Req 30)", () => {
  it("Open Letter goes to the choice, where nothing plays, and the pick starts the greeting", () => {
    const choose = run(["OPEN_TO_CHOICE"]);
    expect(choose.scene).toBe("choose");
    expect(scenePlaysMedia(choose.scene)).toBeNull();
    const greeting = run(["PICK"], choose);
    expect(greeting.scene).toBe("greeting");
    expect(greeting.run).toBe(choose.run + 1);
    expect(scenePlaysMedia(greeting.scene)).toBe("greeting");
  });
  it("only a choice can be picked, and only a sealed letter opens to the choice", () => {
    expect(run(["PICK"]).scene).toBe("sealed");
    expect(run(["OPEN", "OPEN_TO_CHOICE"]).scene).toBe("greeting");
    expect(run(["OPEN_TO_CHOICE", "OPEN_TO_CHOICE"]).scene).toBe("choose");
  });
  it("clip and error events cannot move the choice along", () => {
    expect(run(["OPEN_TO_CHOICE", "GREETING_ENDED", "SCARE_ENDED", "MEDIA_ERROR", "PLAY_BLOCKED", "TRANSITION_START"]).scene).toBe("choose");
  });
  it("Skip to Message works from the choice and keeps the sound off", () => {
    const s = run(["OPEN_TO_CHOICE", "SKIP"]);
    expect(s.scene).toBe("final");
    expect(s.soundOn).toBe(false);
  });
  it("after the pick the rest of the timeline is unchanged", () => {
    expect(run(["OPEN_TO_CHOICE", "PICK", "GREETING_ENDED", "SCARE_ENDED"]).scene).toBe("final");
  });
});
