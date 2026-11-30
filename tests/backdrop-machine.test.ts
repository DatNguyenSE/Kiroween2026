import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  backdropReducer,
  initialBackdropState,
  landingRevealed,
  shareVisible,
  shouldHoldOnNavigate,
  showsBackdrop,
  stillFor,
  type BackdropEvent,
  type BackdropState,
} from "@/components/backdrop/backdrop-machine";
import { BACKDROP } from "@/lib/config";
import { maxFlashesPerSecond, parseLuma } from "@/lib/media/flash";

const run = (events: BackdropEvent["type"][], from: BackdropState) => events.reduce((s, type) => backdropReducer(s, { type } as BackdropEvent), from);

describe("backdrop state machine (Req 29)", () => {
  it("starts at the gate on / and on the held frame everywhere else (29.1, 29.3)", () => {
    expect(initialBackdropState("/", false).phase).toBe("intro");
    expect(initialBackdropState("/create", false).phase).toBe("held");
    expect(initialBackdropState("/demo", false).phase).toBe("held");
  });

  it("plays nothing and shows content at once in instant mode (29.11)", () => {
    const s = initialBackdropState("/", true);
    expect(s.phase).toBe("held");
    expect(run(["EXPLORE", "PLAY_OUTRO"], s).phase).toBe("held");
  });

  it("runs intro -> introPlaying -> held on Explore (29.2)", () => {
    let s = initialBackdropState("/", false);
    s = run(["EXPLORE"], s);
    expect(s.phase).toBe("introPlaying");
    expect(landingRevealed(s.phase)).toBe(false);
    s = run(["INTRO_DONE"], s);
    expect(s.phase).toBe("held");
    expect(landingRevealed(s.phase)).toBe(true);
  });

  it("ignores events that do not fit the phase", () => {
    const intro = initialBackdropState("/", false);
    expect(run(["INTRO_DONE", "PLAY_OUTRO", "OUTRO_DONE"], intro).phase).toBe("intro");
    const held = initialBackdropState("/create", false);
    expect(run(["EXPLORE", "INTRO_DONE", "OUTRO_DONE"], held).phase).toBe("held");
  });

  it("plays the outro only from the held frame and ends on the last frame (29.5)", () => {
    let s = initialBackdropState("/create", false);
    s = run(["PLAY_OUTRO"], s);
    expect(s.phase).toBe("outroPlaying");
    expect(shareVisible(s.phase)).toBe(false);
    s = run(["OUTRO_DONE"], s);
    expect(s.phase).toBe("ended");
    expect(shareVisible(s.phase)).toBe(true);
    expect(stillFor(s.phase)).toBe("end");
  });

  it("shows the share section at once when the video fails (29.7)", () => {
    let s = initialBackdropState("/create", false);
    s = run(["LOAD_ERROR"], s);
    expect(s.failed).toBe(true);
    s = run(["PLAY_OUTRO"], s);
    expect(s.phase).toBe("ended");
    expect(shareVisible(s.phase)).toBe(true);
    // A failure mid-outro also ends it.
    const mid = run(["LOAD_ERROR"], run(["PLAY_OUTRO"], initialBackdropState("/create", false)));
    expect(mid.phase).toBe("ended");
  });

  it("skips the gate when the video failed to load", () => {
    const s = run(["LOAD_ERROR", "EXPLORE"], initialBackdropState("/", false));
    expect(s.phase).toBe("held");
  });

  it("falls back to held when the intro video fails mid-play", () => {
    const s = run(["EXPLORE", "LOAD_ERROR"], initialBackdropState("/", false));
    expect(s.phase).toBe("held");
    expect(s.failed).toBe(true);
  });

  it("returns to the held frame for another card (29.9)", () => {
    const ended = run(["PLAY_OUTRO", "OUTRO_DONE"], initialBackdropState("/create", false));
    expect(run(["HOLD"], ended).phase).toBe("held");
    expect(stillFor("held")).toBe("held");
  });

  it("switches to instant mode when reduced motion appears mid-session", () => {
    const s = run(["EXPLORE", "SET_INSTANT"], initialBackdropState("/", false));
    expect(s.instant).toBe(true);
    expect(s.phase).toBe("held");
  });

  it("uses the right still for each phase", () => {
    expect(stillFor("intro")).toBe("start");
    expect(stillFor("introPlaying")).toBe("held");
    expect(stillFor("outroPlaying")).toBe("held");
  });

  it("holds when leaving a route that owns the phase", () => {
    expect(shouldHoldOnNavigate("intro", "/create")).toBe(true);
    expect(shouldHoldOnNavigate("introPlaying", "/demo")).toBe(true);
    expect(shouldHoldOnNavigate("intro", "/")).toBe(false);
    expect(shouldHoldOnNavigate("ended", "/")).toBe(true);
    expect(shouldHoldOnNavigate("outroPlaying", "/c/abc")).toBe(true);
    expect(shouldHoldOnNavigate("held", "/create")).toBe(false);
  });

  it("shows the backdrop on /create and /demo only, never on a card link (29.4)", () => {
    // The home page shows the letter choice, not the video.
    expect(showsBackdrop("/")).toBe(false);
    expect(showsBackdrop("/create")).toBe(true);
    expect(showsBackdrop("/demo")).toBe(true);
    expect(showsBackdrop("/c/abcDEF123")).toBe(false);
    expect(showsBackdrop("/dev/mailbox")).toBe(false);
  });
});

describe("backdrop assets and flash estimate (Req 29.12, 29.14)", () => {
  it("keeps the held seek just after the intro end", () => {
    expect(BACKDROP.introEndSeconds).toBe(2.15);
    expect(BACKDROP.heldSeekSeconds).toBeGreaterThanOrEqual(BACKDROP.introEndSeconds);
    expect(BACKDROP.heldSeekSeconds - BACKDROP.introEndSeconds).toBeLessThan(0.05);
  });

  it("ships the video and the three stills", () => {
    const root = process.cwd();
    for (const rel of [BACKDROP.video, ...Object.values(BACKDROP.stills)]) {
      expect(fs.existsSync(path.join(root, "public", rel)), rel).toBe(true);
    }
  });

  it("records a measured evidence file within the limits", () => {
    const file = path.join(process.cwd(), "docs", "evidence", "backdrop.json");
    const e = JSON.parse(fs.readFileSync(file, "utf8")) as { maxFlashesPerSecond: number; problems: string[]; after: { truePeakDbtp: number; shortTermMaxLufs: number }; keyframeAtIntroEnd: boolean };
    expect(e.problems).toEqual([]);
    expect(e.maxFlashesPerSecond).toBeLessThanOrEqual(BACKDROP.maxFlashesPerSecond);
    expect(e.after.truePeakDbtp).toBeLessThanOrEqual(-1.5);
    expect(e.after.shortTermMaxLufs).toBeLessThanOrEqual(-14);
    expect(e.keyframeAtIntroEnd).toBe(true);
  });

  it("counts flashes per second from frame luma", () => {
    const steady = Array.from({ length: 60 }, () => 80);
    expect(maxFlashesPerSecond(steady, 30)).toBe(0);
    // Dark/bright alternation every frame: 29 large changes in one second is far over the limit.
    const strobe = Array.from({ length: 60 }, (_, i) => (i % 2 ? 220 : 20));
    expect(maxFlashesPerSecond(strobe, 30)).toBeGreaterThan(3);
    // One slow fade is not a flash.
    const fade = Array.from({ length: 60 }, (_, i) => 20 + i * 2);
    expect(maxFlashesPerSecond(fade, 30)).toBe(0);
    // Two flashes in a second stay under the limit.
    const two = Array.from({ length: 60 }, (_, i) => (i === 10 || i === 20 ? 230 : 20));
    expect(maxFlashesPerSecond(two, 30)).toBeLessThanOrEqual(3);
  });

  it("parses signalstats output", () => {
    const out = "frame:0 pts:0 pts_time:0\nlavfi.signal_stats.YAVG=12.5\nframe:1 pts:1\nlavfi.signal_stats.YAVG=40\n";
    expect(parseLuma(out)).toEqual([12.5, 40]);
  });
});
