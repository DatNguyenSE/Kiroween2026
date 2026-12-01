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

describe("rituals between the greeting and the ending (Req 41)", () => {
  const videoDread = playerStateFor(true, "video", "popper");
  const videoWish = playerStateFor(false, "video", "popper");
  const cardDread = playerStateFor(true, "card", "unwrap");
  const cardWish = playerStateFor(false, "card", "knock");

  it("cards without a ritual keep ritual null", () => {
    expect(initialPlayerState.ritual).toBeNull();
    expect(playerStateFor(true).ritual).toBeNull();
    expect(playerStateFor(false, "card").ritual).toBeNull();
    expect(videoDread).toMatchObject({ scene: "sealed", ritual: "popper", cardFrom: "start" });
  });

  describe("video, Dread", () => {
    it("runs greeting -> ritual -> jumpscare -> final", () => {
      let s = run(["OPEN"], videoDread);
      expect(s).toMatchObject({ scene: "greeting", soundOn: true });
      s = run(["GREETING_ENDED"], s);
      expect(s).toMatchObject({ scene: "ritual", transitioning: false, ritual: "popper" });
      s = run(["RITUAL_DONE"], s);
      expect(s).toMatchObject({ scene: "jumpscare", transitioning: false });
      s = run(["SCARE_ENDED"], s);
      expect(s.scene).toBe("final");
    });

    it("ignores TRANSITION_START, so the ritual wait looks the same in both moods", () => {
      const s = run(["OPEN", "TRANSITION_START"], videoDread);
      expect(s).toMatchObject({ scene: "greeting", transitioning: false });
      expect(run(["GREETING_ENDED"], s)).toMatchObject({ scene: "ritual", transitioning: false });
    });
  });

  describe("video, Wish", () => {
    it("runs greeting -> ritual -> final", () => {
      const s = run(["OPEN", "GREETING_ENDED"], videoWish);
      expect(s).toMatchObject({ scene: "ritual", transitioning: false });
      expect(run(["RITUAL_DONE"], s).scene).toBe("final");
    });
  });

  describe("animated card, Dread", () => {
    it("runs card -> ritual -> card after the ritual -> final", () => {
      let s = run(["OPEN"], cardDread);
      expect(s).toMatchObject({ scene: "card", cardFrom: "start", run: 1 });
      s = run(["LETTER_ENDED"], s);
      expect(s).toMatchObject({ scene: "ritual", cardFrom: "start" });
      s = run(["RITUAL_DONE"], s);
      // Not a fresh open: run stays, so the resting letter is not remounted.
      expect(s).toMatchObject({ scene: "card", cardFrom: "afterRitual", run: 1 });
      s = run(["CARD_ENDED"], s);
      expect(s.scene).toBe("final");
    });
  });

  describe("animated card, Wish", () => {
    it("runs card -> ritual -> final", () => {
      const s = run(["OPEN", "LETTER_ENDED"], cardWish);
      expect(s.scene).toBe("ritual");
      expect(run(["RITUAL_DONE"], s).scene).toBe("final");
    });
  });

  describe("LETTER_ENDED", () => {
    it("is ignored without a ritual", () => {
      const s = run(["OPEN", "LETTER_ENDED"], playerStateFor(true, "card"));
      expect(s).toMatchObject({ scene: "card", cardFrom: "start" });
      expect(run(["OPEN", "LETTER_ENDED"], playerStateFor(false, "card")).scene).toBe("card");
    });

    it("is ignored when the card did not start at the letter", () => {
      const atScare = run(["OPEN_AT_SCARE", "LETTER_ENDED"], cardDread);
      expect(atScare).toMatchObject({ scene: "card", cardFrom: "scare" });
      const after = run(["OPEN", "LETTER_ENDED", "RITUAL_DONE", "LETTER_ENDED"], cardDread);
      expect(after).toMatchObject({ scene: "card", cardFrom: "afterRitual" });
    });

    it("is ignored outside the card scene and for video cards", () => {
      expect(run(["LETTER_ENDED"], cardDread).scene).toBe("sealed");
      expect(run(["OPEN", "LETTER_ENDED"], videoDread).scene).toBe("greeting");
      expect(run(["OPEN", "SKIP", "LETTER_ENDED"], cardDread).scene).toBe("final");
    });
  });

  it("Skip goes from the ritual straight to the final card", () => {
    expect(run(["OPEN", "GREETING_ENDED", "SKIP"], videoDread)).toMatchObject({ scene: "final", transitioning: false });
    expect(run(["OPEN", "LETTER_ENDED", "SKIP"], cardDread).scene).toBe("final");
    expect(run(["OPEN", "GREETING_ENDED", "SKIP"], videoWish).scene).toBe("final");
  });

  it("a broken greeting continues to the ritual", () => {
    const err = run(["OPEN", "MEDIA_ERROR"], videoDread);
    expect(err).toMatchObject({ scene: "error", errorKind: "media", resumeScene: "greeting" });
    expect(run(["CONTINUE"], err)).toMatchObject({ scene: "ritual", errorKind: null, resumeScene: null, transitioning: false });
    expect(run(["OPEN", "MEDIA_ERROR", "CONTINUE"], videoWish).scene).toBe("ritual");
    // A broken jumpscare after the ritual still ends on the final card.
    expect(run(["OPEN", "GREETING_ENDED", "RITUAL_DONE", "MEDIA_ERROR", "CONTINUE"], videoDread).scene).toBe("final");
    // Blocked playback resumes the greeting, as before.
    expect(run(["OPEN", "PLAY_BLOCKED", "CONTINUE"], videoDread).scene).toBe("greeting");
  });

  it("the jumpscare preview bypasses the ritual", () => {
    const v = run(["OPEN_AT_SCARE"], videoDread);
    expect(v.scene).toBe("jumpscare");
    expect(run(["SCARE_ENDED"], v).scene).toBe("final");
    const c = run(["OPEN_AT_SCARE"], cardDread);
    expect(c).toMatchObject({ scene: "card", cardFrom: "scare" });
    expect(run(["CARD_ENDED"], c).scene).toBe("final");
    expect(run(["OPEN_AT_SCARE"], videoWish).scene).toBe("sealed");
  });

  it("reset keeps the ritual and starts sealed again", () => {
    expect(run(["OPEN", "GREETING_ENDED", "RESET"], videoDread)).toMatchObject({ scene: "sealed", ritual: "popper", hasScare: true, kind: "video", run: 1 });
    expect(run(["OPEN", "LETTER_ENDED", "RITUAL_DONE", "RESET"], cardDread)).toMatchObject({ scene: "sealed", ritual: "unwrap", kind: "card", cardFrom: "start" });
  });

  it("the ritual plays no media and ignores media errors", () => {
    expect(scenePlaysMedia("ritual")).toBeNull();
    const r = run(["OPEN", "GREETING_ENDED"], videoDread);
    expect(run(["MEDIA_ERROR"], r)).toEqual(r);
    expect(run(["PLAY_BLOCKED"], r)).toEqual(r);
    expect(run(["SCARE_ENDED", "CARD_ENDED", "GREETING_ENDED", "TRANSITION_START"], r)).toEqual(r);
  });

  it("RITUAL_DONE outside the ritual scene is ignored", () => {
    expect(run(["RITUAL_DONE"], videoDread).scene).toBe("sealed");
    expect(run(["OPEN", "RITUAL_DONE"], videoDread).scene).toBe("greeting");
    expect(run(["OPEN", "RITUAL_DONE"], cardDread)).toMatchObject({ scene: "card", cardFrom: "start" });
    expect(run(["OPEN", "GREETING_ENDED", "RITUAL_DONE", "RITUAL_DONE"], videoDread).scene).toBe("jumpscare");
    expect(run(["OPEN", "MEDIA_ERROR", "RITUAL_DONE"], videoDread).scene).toBe("error");
    expect(run(["OPEN", "SKIP", "RITUAL_DONE"], videoDread).scene).toBe("final");
    // A ritual-less card never enters the ritual.
    expect(run(["OPEN", "GREETING_ENDED", "RITUAL_DONE"], playerStateFor(true)).scene).toBe("jumpscare");
  });

  it("mute and sound on work during the ritual", () => {
    const r = run(["OPEN", "GREETING_ENDED", "MUTE"], videoDread);
    expect(r).toMatchObject({ scene: "ritual", soundOn: false });
    expect(run(["SOUND_ON"], r)).toMatchObject({ scene: "ritual", soundOn: true });
  });
});
