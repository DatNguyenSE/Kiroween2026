import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// Simulate a runtime where loudness cannot be measured (Req 13.5).
vi.mock("@/lib/media/measure", () => ({ measureLoudness: vi.fn(async () => null), parseEbur128: () => null }));

describe("silent fallback (Req 13.5)", () => {
  it("strips audio when loudness cannot be verified", async () => {
    const { processClip } = await import("@/lib/media/process");
    const { probeMedia } = await import("@/lib/media/probe");
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wd-fb-")), "out.mp4");
    const res = await processClip(path.join(process.cwd(), "fixtures", "loud-scare.mp4"), out, "scare");
    expect(res.audioSilent).toBe(true);
    expect(res.hasAudio).toBe(false);
    const p = await probeMedia(out, fs.statSync(out).size);
    expect(p.audioCodec).toBeNull();
  });
});
