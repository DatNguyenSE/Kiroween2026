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

describe("Dread spirit board flow (Req 45 to 48)", () => {
  // A Dread card with a spirit challenge. The template kind and ritual stay in the data but are not played.
  const spirit = playerStateFor(true, "card", "unwrap", { spirit: true });
  const spiritVideo = playerStateFor(true, "video", "popper", { spirit: true });

  it("defaults: no spirit flag on old states, zero attempts, no scare kind", () => {
    expect(initialPlayerState).toMatchObject({ spirit: false, attempts: 0, scareKind: null });
    expect(playerStateFor(false, "card", "knock")).toMatchObject({ spirit: false });
    expect(spirit).toMatchObject({ scene: "sealed", spirit: true, attempts: 0, scareKind: null });
  });

  it("Open Letter goes to refuse with sound on, for card and video templates alike", () => {
    expect(run(["OPEN"], spirit)).toMatchObject({ scene: "refuse", soundOn: true, run: 1 });
    expect(run(["OPEN"], spiritVideo)).toMatchObject({ scene: "refuse", soundOn: true });
  });

  it("refuse -> board on REFUSED_DONE, and nothing else moves refuse", () => {
    const r = run(["OPEN"], spirit);
    expect(run(["GREETING_ENDED", "LETTER_ENDED", "CARD_ENDED", "SPIRIT_WRONG", "SPIRIT_RIGHT", "HAND_IMPACT", "READ", "RETRY"], r).scene).toBe("refuse");
    expect(run(["REFUSED_DONE"], r).scene).toBe("board");
  });

  it("a wrong letter: board -> hand (wrong) -> aftermath -> final via READ", () => {
    let s = run(["OPEN", "REFUSED_DONE", "SPIRIT_WRONG"], spirit);
    expect(s).toMatchObject({ scene: "hand", scareKind: "wrong", attempts: 0 });
    s = run(["HAND_IMPACT"], s);
    expect(s).toMatchObject({ scene: "aftermath", scareKind: "wrong" });
    expect(run(["READ"], s).scene).toBe("final");
  });

  it("RETRY after a wrong letter returns to a fresh board and increments attempts", () => {
    const a = run(["OPEN", "REFUSED_DONE", "SPIRIT_WRONG", "HAND_IMPACT"], spirit);
    const b = run(["RETRY"], a);
    expect(b).toMatchObject({ scene: "board", attempts: 1, scareKind: null, run: a.run });
    const c = run(["SPIRIT_WRONG", "HAND_IMPACT", "RETRY"], b);
    expect(c).toMatchObject({ scene: "board", attempts: 2 });
  });

  it("the whole word right: board -> opened -> hand (tooEasy) -> aftermath, where only READ works", () => {
    let s = run(["OPEN", "REFUSED_DONE", "SPIRIT_RIGHT"], spirit);
    expect(s).toMatchObject({ scene: "opened", scareKind: "tooEasy" });
    s = run(["OPENED_DONE"], s);
    expect(s).toMatchObject({ scene: "hand", scareKind: "tooEasy" });
    s = run(["HAND_IMPACT"], s);
    expect(s).toMatchObject({ scene: "aftermath", scareKind: "tooEasy" });
    expect(run(["RETRY"], s)).toEqual(s);
    expect(run(["READ"], s).scene).toBe("final");
  });

  it("a right word after a retry keeps the attempt count", () => {
    const s = run(["OPEN", "REFUSED_DONE", "SPIRIT_WRONG", "HAND_IMPACT", "RETRY", "SPIRIT_RIGHT", "OPENED_DONE"], spirit);
    expect(s).toMatchObject({ scene: "hand", scareKind: "tooEasy", attempts: 1 });
  });

  it("Skip goes from board and opened to the final card", () => {
    expect(run(["OPEN", "REFUSED_DONE", "SKIP"], spirit).scene).toBe("final");
    expect(run(["OPEN", "REFUSED_DONE", "SPIRIT_RIGHT", "SKIP"], spirit).scene).toBe("final");
  });

  it("Skip is ignored during hand and aftermath", () => {
    const hand = run(["OPEN", "REFUSED_DONE", "SPIRIT_WRONG"], spirit);
    expect(run(["SKIP"], hand)).toEqual(hand);
    const after = run(["HAND_IMPACT"], hand);
    expect(run(["SKIP"], after)).toEqual(after);
    const tooEasy = run(["OPEN", "REFUSED_DONE", "SPIRIT_RIGHT", "OPENED_DONE"], spirit);
    expect(run(["SKIP"], tooEasy)).toEqual(tooEasy);
  });

  it("events out of order are ignored", () => {
    const board = run(["OPEN", "REFUSED_DONE"], spirit);
    expect(run(["OPENED_DONE", "HAND_IMPACT", "READ", "RETRY", "REFUSED_DONE"], board)).toEqual(board);
    const opened = run(["SPIRIT_RIGHT"], board);
    expect(run(["SPIRIT_WRONG", "SPIRIT_RIGHT", "HAND_IMPACT", "READ"], opened)).toEqual(opened);
    const hand = run(["SPIRIT_WRONG"], board);
    expect(run(["SPIRIT_WRONG", "SPIRIT_RIGHT", "OPENED_DONE", "READ", "RETRY"], hand)).toEqual(hand);
    // The spirit events do nothing on a card without the spirit flag.
    const wish = run(["OPEN"], playerStateFor(false, "card", "knock"));
    expect(run(["REFUSED_DONE", "SPIRIT_WRONG", "SPIRIT_RIGHT", "HAND_IMPACT"], wish)).toEqual(wish);
  });

  it("the spirit scenes ignore media and template events", () => {
    const board = run(["OPEN", "REFUSED_DONE"], spirit);
    expect(run(["MEDIA_ERROR", "PLAY_BLOCKED", "GREETING_ENDED", "SCARE_ENDED", "CARD_ENDED", "LETTER_ENDED", "RITUAL_DONE", "TRANSITION_START"], board)).toEqual(board);
    for (const sc of ["refuse", "board", "opened", "hand", "aftermath"] as const) expect(scenePlaysMedia(sc)).toBeNull();
  });

  it("the jumpscare preview goes straight to the hand, kind wrong, then the overlay and the final card", () => {
    const s = run(["OPEN_AT_SCARE"], spirit);
    expect(s).toMatchObject({ scene: "hand", scareKind: "wrong", attempts: 0, soundOn: true, run: 1 });
    expect(run(["HAND_IMPACT", "READ"], s).scene).toBe("final");
    expect(run(["OPEN_AT_SCARE"], spiritVideo).scene).toBe("hand");
  });

  it("mute and sound on work in the board and keep the scene", () => {
    const m = run(["OPEN", "REFUSED_DONE", "MUTE"], spirit);
    expect(m).toMatchObject({ scene: "board", soundOn: false });
    expect(run(["SOUND_ON"], m)).toMatchObject({ scene: "board", soundOn: true });
  });

  it("reset keeps the spirit flag and clears attempts and the scare kind", () => {
    const s = run(["OPEN", "REFUSED_DONE", "SPIRIT_WRONG", "HAND_IMPACT", "RETRY", "SPIRIT_WRONG", "RESET"], spirit);
    expect(s).toMatchObject({ scene: "sealed", spirit: true, attempts: 0, scareKind: null, run: 1 });
    expect(run(["OPEN"], s)).toMatchObject({ scene: "refuse", run: 2, attempts: 0 });
  });
});

describe("box flow (Req 49 to 51, the wooden box and the lying demon)", () => {
  // Every card starts at the closed box when the box flag is on. Wish has no spirit challenge; Dread does.
  const wish = playerStateFor(false, "card", "unwrap", { box: true });
  const wishVideo = playerStateFor(false, "video", "popper", { box: true });
  const dread = playerStateFor(true, "card", "unwrap", { spirit: true, box: true });
  const dreadVideo = playerStateFor(true, "video", "popper", { spirit: true, box: true });

  it("starts at the closed box, silent, with no misses, and plays nothing", () => {
    for (const s of [wish, wishVideo, dread, dreadVideo]) expect(s).toMatchObject({ scene: "box", box: true, soundOn: false, misses: 0, run: 0 });
    expect(scenePlaysMedia("box")).toBeNull();
    // Old states keep the envelope.
    expect(initialPlayerState).toMatchObject({ scene: "sealed", box: false, misses: 0 });
  });

  it("ignores the envelope and media events at the closed box", () => {
    expect(run(["OPEN", "GREETING_ENDED", "SCARE_ENDED", "CARD_ENDED", "MEDIA_ERROR", "BOX_OPENED", "SPIRIT_MISS", "SKIP"], wish)).toEqual(wish);
    expect(run(["OPEN", "REFUSED_DONE", "BOX_OPENED", "SPIRIT_MISS", "SPIRIT_WRONG", "SKIP", "SUMMON", "HAND_IMPACT", "RETRY", "READ"], dread)).toEqual(dread);
    expect(playerReducer(dread, { type: "BOARD_ENTERED", right: true })).toEqual(dread);
    expect(playerReducer(dread, { type: "KEY_SUBMITTED", right: true })).toEqual(dread);
  });

  it("BOX_OPEN is ignored outside the box flow and outside the box scene", () => {
    expect(run(["BOX_OPEN"], initialPlayerState)).toEqual(initialPlayerState);
    const opening = run(["BOX_OPEN"], wish);
    expect(run(["BOX_OPEN"], opening)).toEqual(opening);
  });

  describe("Wish", () => {
    it("box -> opening (sound on) -> BOX_OPENED -> final, for card and video templates", () => {
      for (const from of [wish, wishVideo]) {
        const s = run(["BOX_OPEN"], from);
        expect(s).toMatchObject({ scene: "opening", soundOn: true, run: 1 });
        expect(scenePlaysMedia("opening")).toBeNull();
        expect(run(["BOX_OPENED"], s).scene).toBe("final");
      }
    });
    it("never plays the greeting, a ritual or a scare", () => {
      const s = run(["BOX_OPEN"], wish);
      expect(run(["GREETING_ENDED", "LETTER_ENDED", "RITUAL_DONE", "CARD_ENDED", "SPIRIT_MISS", "SPIRIT_WRONG", "SPIRIT_RIGHT"], s)).toEqual(s);
      expect(run(["OPEN_AT_SCARE"], wish)).toEqual(wish);
    });
    it("Skip from the opening goes to the final card", () => {
      expect(run(["BOX_OPEN", "SKIP"], wish).scene).toBe("final");
    });
  });

  describe("Dread: the wooden box and the lying demon", () => {
    const step = (events: PlayerEvent[], from: PlayerState) => events.reduce(playerReducer, from);
    const entered = (right: boolean): PlayerEvent => ({ type: "BOARD_ENTERED", right });
    const key = (right: boolean): PlayerEvent => ({ type: "KEY_SUBMITTED", right });
    const keyLocked = run(["BOX_OPEN", "BOX_OPENED"], dread);
    const onBoard = run(["SUMMON"], keyLocked);
    const keyOpen = step([entered(true)], onBoard);

    it("box -> locked (sound on) -> BOX_OPENED -> keyLocked -> SUMMON -> board", () => {
      const l = run(["BOX_OPEN"], dread);
      expect(l).toMatchObject({ scene: "locked", soundOn: true, run: 1, attempts: 0, scareKind: null });
      expect(scenePlaysMedia("locked")).toBeNull();
      expect(run(["SUMMON", "HAND_IMPACT", "RETRY", "READ", "OPENED_DONE"], l)).toEqual(l);
      expect(step([entered(true), key(true)], l)).toEqual(l);
      expect(keyLocked.scene).toBe("keyLocked");
      expect(step([entered(true), key(true)], keyLocked)).toEqual(keyLocked);
      expect(onBoard).toMatchObject({ scene: "board", scareKind: null, attempts: 0 });
      expect(run(["BOX_OPEN", "BOX_OPENED", "SUMMON"], dreadVideo).scene).toBe("board");
      for (const sc of ["keyLocked", "keyOpen", "lettered"] as const) expect(scenePlaysMedia(sc)).toBeNull();
    });

    it("the right letters on the board open the key lock", () => {
      expect(keyOpen).toMatchObject({ scene: "keyOpen", scareKind: null });
      // The board answers once; a second answer or a summon is ignored.
      expect(step([entered(false)], keyOpen)).toEqual(keyOpen);
      expect(run(["SUMMON", "BOX_OPENED"], keyOpen)).toEqual(keyOpen);
    });

    it("the right key: keyOpen -> lettered -> OPENED_DONE -> hand (tooEasy) -> aftermath, where only READ works", () => {
      let s = step([key(true)], keyOpen);
      expect(s).toMatchObject({ scene: "lettered", scareKind: "tooEasy" });
      expect(step([key(true), entered(true)], s)).toEqual(s);
      s = run(["OPENED_DONE"], s);
      expect(s).toMatchObject({ scene: "hand", scareKind: "tooEasy" });
      s = run(["HAND_IMPACT"], s);
      expect(s).toMatchObject({ scene: "aftermath", scareKind: "tooEasy" });
      expect(run(["RETRY"], s)).toEqual(s);
      expect(run(["READ"], s).scene).toBe("final");
    });

    it("wrong letters on the board (the demon's lie) bring the hand, kind wrong", () => {
      const hand = step([entered(false)], onBoard);
      expect(hand).toMatchObject({ scene: "hand", scareKind: "wrong", attempts: 0 });
      expect(run(["HAND_IMPACT"], hand)).toMatchObject({ scene: "aftermath", scareKind: "wrong" });
    });

    it("a wrong key brings the hand, kind wrong", () => {
      expect(step([key(false)], keyOpen)).toMatchObject({ scene: "hand", scareKind: "wrong" });
    });

    it("after a wrong answer only Try again works: back to the board, attempts + 1, the same run", () => {
      for (const after of [step([entered(false), { type: "HAND_IMPACT" }], onBoard), step([key(false), { type: "HAND_IMPACT" }], keyOpen)]) {
        expect(run(["READ", "SKIP", "SUMMON"], after)).toEqual(after);
        const again = run(["RETRY"], after);
        expect(again).toMatchObject({ scene: "board", attempts: 1, scareKind: null, run: after.run });
        expect(step([entered(false), { type: "HAND_IMPACT" }, { type: "RETRY" }], again)).toMatchObject({ scene: "board", attempts: 2 });
      }
    });

    it("a right answer after a retry keeps the attempt count", () => {
      const s = step([entered(false), { type: "HAND_IMPACT" }, { type: "RETRY" }, entered(true), key(true), { type: "OPENED_DONE" }], onBoard);
      expect(s).toMatchObject({ scene: "hand", scareKind: "tooEasy", attempts: 1 });
    });

    it("Skip does nothing anywhere in the Dread flow", () => {
      const scenes = [
        run(["BOX_OPEN"], dread),
        keyLocked,
        onBoard,
        keyOpen,
        step([key(true)], keyOpen),
        step([entered(false)], onBoard),
        step([entered(false), { type: "HAND_IMPACT" }], onBoard),
        step([key(true), { type: "OPENED_DONE" }, { type: "HAND_IMPACT" }], keyOpen),
      ];
      for (const s of scenes) expect(run(["SKIP"], s)).toEqual(s);
      expect(run(["SKIP"], dread)).toEqual(dread);
    });

    it("the old gift-box lid events do nothing in the wooden box flow", () => {
      expect(run(["SPIRIT_MISS", "SPIRIT_WRONG", "SPIRIT_RIGHT", "REFUSED_DONE"], onBoard)).toEqual(onBoard);
      expect(run(["SPIRIT_MISS", "SPIRIT_WRONG", "SPIRIT_RIGHT"], keyOpen)).toEqual(keyOpen);
    });

    it("the box flow ignores media and template events", () => {
      expect(run(["MEDIA_ERROR", "PLAY_BLOCKED", "GREETING_ENDED", "SCARE_ENDED", "CARD_ENDED", "LETTER_ENDED", "RITUAL_DONE", "TRANSITION_START"], onBoard)).toEqual(onBoard);
    });

    it("mute and sound on keep the scene", () => {
      for (const s of [keyLocked, onBoard, keyOpen]) {
        const m = run(["MUTE"], s);
        expect(m).toMatchObject({ scene: s.scene, soundOn: false });
        expect(run(["SOUND_ON"], m)).toMatchObject({ scene: s.scene, soundOn: true });
      }
    });

    it("the jumpscare preview goes from the box straight to the hand, kind wrong, and Try again returns to the board", () => {
      const s = run(["OPEN_AT_SCARE"], dread);
      expect(s).toMatchObject({ scene: "hand", scareKind: "wrong", soundOn: true, run: 1, attempts: 0 });
      const after = run(["HAND_IMPACT"], s);
      expect(run(["READ"], after)).toEqual(after);
      expect(run(["RETRY"], after)).toMatchObject({ scene: "board", attempts: 1 });
    });

    it("reset returns to the closed box", () => {
      const s = step([entered(false), { type: "HAND_IMPACT" }, { type: "RETRY" }, { type: "RESET" }], onBoard);
      expect(s).toMatchObject({ scene: "box", box: true, spirit: true, attempts: 0, scareKind: null, run: 1 });
      expect(run(["BOX_OPEN"], s)).toMatchObject({ scene: "locked", run: 2 });
      expect(run(["BOX_OPEN", "SKIP", "RESET"], wish)).toMatchObject({ scene: "box", box: true, spirit: false });
    });
  });
});

describe("carton box flow (rituals contract, Carton box sprint)", () => {
  const wish = playerStateFor(false, "card", "unwrap", { carton: true });
  const dread = playerStateFor(true, "card", "unwrap", { spirit: true, carton: true });
  const go = (events: PlayerEvent[], from: PlayerState) => events.reduce(playerReducer, from);
  const done = (stage: "jolt" | "opening" | "front" | "head" | "backHead" | "backCalm" | "lettered" | "letterDrop"): PlayerEvent => ({ type: "STAGE_DONE", stage });
  const entered: PlayerEvent = { type: "BOARD_ENTERED", right: true };
  const enteredWrong: PlayerEvent = { type: "BOARD_ENTERED", right: false };
  const key = (right: boolean): PlayerEvent => ({ type: "KEY_SUBMITTED", right });
  const keyLocked = go([{ type: "BOX_OPEN" }, done("jolt")], dread);
  const onBoard = go([{ type: "SUMMON" }], keyLocked);
  const keyOpen = go([entered, done("front")], onBoard);

  it("starts at the closed box, silent, in both moods", () => {
    for (const s of [wish, dread]) expect(s).toMatchObject({ scene: "box", box: true, carton: true, soundOn: false, run: 0 });
    expect(initialPlayerState.carton).toBe(false);
    for (const sc of ["jolt", "boxFront", "head", "backHead", "letterDrop"] as const) expect(scenePlaysMedia(sc)).toBeNull();
  });

  it("Wish: box -> opening (sound on) -> STAGE_DONE opening -> final; Skip works in the opening", () => {
    const s = go([{ type: "BOX_OPEN" }], wish);
    expect(s).toMatchObject({ scene: "opening", soundOn: true, run: 1 });
    expect(go([done("jolt"), { type: "BOX_OPENED" }], s)).toEqual(s);
    expect(go([done("opening")], s).scene).toBe("final");
    expect(go([{ type: "SKIP" }], s).scene).toBe("final");
    expect(go([{ type: "OPEN_AT_SCARE" }], wish)).toEqual(wish);
  });

  it("Dread: box -> jolt -> keyLocked -> SUMMON -> board -> BOARD_ENTERED (right) -> boxFront -> keyOpen", () => {
    const j = go([{ type: "BOX_OPEN" }], dread);
    expect(j).toMatchObject({ scene: "jolt", soundOn: true, run: 1, attempts: 0, scareKind: null });
    expect(go([{ type: "SUMMON" }, done("opening"), done("head")], j)).toEqual(j);
    expect(keyLocked.scene).toBe("keyLocked");
    expect(go([entered, key(true), done("front")], keyLocked)).toEqual(keyLocked);
    expect(onBoard).toMatchObject({ scene: "board", scareKind: null });
    const front = go([entered], onBoard);
    expect(front.scene).toBe("boxFront");
    expect(go([key(true), done("head")], front)).toEqual(front);
    expect(keyOpen).toMatchObject({ scene: "keyOpen", scareKind: null });
  });

  it("a wrong word on the board: backHead (the far box) -> boardCalm -> hand -> aftermath -> Try again -> a fresh board", () => {
    let s = go([enteredWrong], onBoard);
    expect(s).toMatchObject({ scene: "backHead", scareKind: "wrong" });
    // Only the backHead stage ends it; the key modal never opens on this path.
    expect(go([done("head"), done("front"), key(true), key(false), { type: "HAND_IMPACT" }, { type: "SKIP" }], s)).toEqual(s);
    s = go([done("backHead")], s);
    // A false calm: the board and the light come back, then the hand.
    expect(s).toMatchObject({ scene: "boardCalm", scareKind: "wrong" });
    expect(go([done("backHead"), done("head"), entered, { type: "SKIP" }], s)).toEqual(s);
    s = go([done("backCalm")], s);
    expect(s).toMatchObject({ scene: "hand", scareKind: "wrong" });
    s = go([{ type: "HAND_IMPACT" }], s);
    expect(s).toMatchObject({ scene: "aftermath", scareKind: "wrong" });
    expect(go([{ type: "READ" }], s)).toEqual(s);
    const again = go([{ type: "RETRY" }], s);
    expect(again).toMatchObject({ scene: "board", attempts: 1, scareKind: null });
    // The next board can still be answered right.
    expect(go([entered, done("front")], again)).toMatchObject({ scene: "keyOpen", attempts: 1 });
    // backHead is only reachable from the board.
    for (const from of [keyLocked, keyOpen]) expect(go([enteredWrong, done("backHead")], from)).toEqual(from);
  });

  it("a wrong key: head (wrong) -> hand -> aftermath, where only Try again works", () => {
    let s = go([key(false)], keyOpen);
    expect(s).toMatchObject({ scene: "head", scareKind: "wrong" });
    expect(go([{ type: "HAND_IMPACT" }, done("lettered")], s)).toEqual(s);
    s = go([done("head")], s);
    expect(s).toMatchObject({ scene: "hand", scareKind: "wrong" });
    s = go([{ type: "HAND_IMPACT" }], s);
    expect(s).toMatchObject({ scene: "aftermath", scareKind: "wrong" });
    expect(go([{ type: "READ" }, { type: "SKIP" }, { type: "SUMMON" }], s)).toEqual(s);
    const again = go([{ type: "RETRY" }], s);
    expect(again).toMatchObject({ scene: "board", attempts: 1, scareKind: null, run: s.run });
  });

  it("the right key: lettered (the letter) -> head (tooEasy) -> hand -> aftermath, with no letter drop", () => {
    let s = go([key(true)], keyOpen);
    expect(s).toMatchObject({ scene: "lettered", scareKind: "tooEasy" });
    s = go([done("lettered")], s);
    expect(s).toMatchObject({ scene: "head", scareKind: "tooEasy" });
    s = go([done("head"), { type: "HAND_IMPACT" }], s);
    expect(s).toMatchObject({ scene: "aftermath", scareKind: "tooEasy" });
    expect(go([{ type: "RETRY" }], s)).toEqual(s);
    expect(go([{ type: "READ" }], s).scene).toBe("final");
  });

  it("a right key after a retry keeps the attempt count", () => {
    const s = go([key(false), done("head"), { type: "HAND_IMPACT" }, { type: "RETRY" }, entered, done("front"), key(true)], keyOpen);
    expect(s).toMatchObject({ scene: "lettered", attempts: 1 });
  });

  it("Skip does nothing anywhere in Dread, and old events are ignored", () => {
    const scenes = [go([{ type: "BOX_OPEN" }], dread), keyLocked, onBoard, go([entered], onBoard), go([enteredWrong], onBoard), keyOpen, go([key(false)], keyOpen), go([key(true)], keyOpen)];
    for (const s of scenes) {
      expect(go([{ type: "SKIP" }], s)).toEqual(s);
      expect(run(["OPEN", "BOX_OPENED", "OPENED_DONE", "SPIRIT_WRONG", "SPIRIT_RIGHT", "SPIRIT_MISS", "REFUSED_DONE", "MEDIA_ERROR", "GREETING_ENDED", "CARD_ENDED", "RITUAL_DONE"], s)).toEqual(s);
    }
  });

  it("mute and sound on keep the scene", () => {
    for (const s of [keyLocked, onBoard, keyOpen]) {
      const m = run(["MUTE"], s);
      expect(m).toMatchObject({ scene: s.scene, soundOn: false });
      expect(run(["SOUND_ON"], m)).toMatchObject({ scene: s.scene, soundOn: true });
    }
  });

  it("the wrong-answer preview goes from the box straight to the head, then the hand", () => {
    const s = go([{ type: "OPEN_AT_SCARE" }], dread);
    expect(s).toMatchObject({ scene: "head", scareKind: "wrong", soundOn: true, run: 1 });
    expect(go([done("head")], s).scene).toBe("hand");
  });

  it("reset returns to the closed box and keeps the carton flag", () => {
    const s = go([key(false), { type: "RESET" }], keyOpen);
    expect(s).toMatchObject({ scene: "box", carton: true, spirit: true, attempts: 0, scareKind: null, run: 1 });
  });
});
