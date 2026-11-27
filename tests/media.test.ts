import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { assertDecodable, MediaRejection, probeMedia } from "@/lib/media/probe";
import { processClip } from "@/lib/media/process";

const fx = (n: string) => path.join(process.cwd(), "fixtures", n);
const size = (n: string) => fs.statSync(fx(n)).size;
const out = (ext = "mp4") => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wd-media-")), `out.${ext}`);

async function rejection(p: Promise<unknown>): Promise<MediaRejection> {
  try {
    await p;
  } catch (e) {
    if (e instanceof MediaRejection) return e;
    throw e;
  }
  throw new Error("expected a rejection");
}

describe("media validation (Req 12)", () => {
  it("accepts MP4 H.264/AAC and WebM VP9/Opus from the bytes", async () => {
    expect((await probeMedia(fx("loud-scare.mp4"), size("loud-scare.mp4"))).container).toBe("mp4");
    const w = await probeMedia(fx("short-greeting.webm"), size("short-greeting.webm"));
    expect(w.container).toBe("webm");
    expect(w.durationMs).toBeGreaterThan(4900);
  });

  it("rejects a text file renamed .mp4 with an actionable message", async () => {
    const e = await rejection(probeMedia(fx("not-a-video.mp4"), size("not-a-video.mp4")));
    expect(e.code).toBe("malformed");
    expect(e.message).toMatch(/Export the clip as MP4/);
  });

  it("rejects a truncated file", async () => {
    const e = await rejection(processClip(fx("truncated.mp4"), out(), "greeting"));
    expect(["malformed"]).toContain(e.code);
  });

  it("rejects codecs outside the allowed set", async () => {
    if (!fs.existsSync(fx("hevc.mp4"))) return;
    const e = await rejection(probeMedia(fx("hevc.mp4"), size("hevc.mp4")));
    expect(e.code).toBe("unsupported_type");
    expect(e.message).toMatch(/hevc/);
  });

  it("rejects oversize files before probing", async () => {
    const e = await rejection(probeMedia(fx("loud-scare.mp4"), 26 * 1024 * 1024));
    expect(e.code).toBe("too_large");
  });

  it("measures a 26 s clip so the pair check can reject it", async () => {
    const p = await probeMedia(fx("long-greeting.mp4"), size("long-greeting.mp4"));
    expect(p.durationMs).toBeGreaterThan(25_900);
    await assertDecodable(fx("long-greeting.mp4"));
  });

  it("keeps a clip without audio silent and playable", async () => {
    const res = await processClip(fx("silent-greeting.mp4"), out(), "greeting");
    expect(res.hasAudio).toBe(false);
    expect(res.audioSilent).toBe(false);
  });

  it("converts WebM into MP4 H.264/AAC for Safari", async () => {
    const o = out("mp4");
    const res = await processClip(fx("short-greeting.webm"), o, "greeting");
    expect(res.outputContainer).toBe("mp4");
    const p = await probeMedia(o, fs.statSync(o).size);
    expect([p.container, p.videoCodec, p.audioCodec]).toEqual(["mp4", "h264", "aac"]);
    expect(res.hasAudio).toBe(true);
  });
});
