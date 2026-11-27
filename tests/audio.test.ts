import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { scareGainDb } from "@/lib/audio-rules";
import { AUDIO } from "@/lib/config";
import { measureLoudness, parseEbur128 } from "@/lib/media/measure";
import { processClip, requiredGainDb, targetsFor, violations } from "@/lib/media/process";

const fx = (n: string) => path.join(process.cwd(), "fixtures", n);
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wd-test-")), "out.mp4");

describe("audio rules (Req 13)", () => {
  it("pair rule only attenuates the scare, never boosts", () => {
    expect(scareGainDb({ hasAudio: true, integratedLufs: -20 }, { hasAudio: true, integratedLufs: -14 })).toBe(-6);
    expect(scareGainDb({ hasAudio: true, integratedLufs: -14 }, { hasAudio: true, integratedLufs: -20 })).toBe(0);
    expect(scareGainDb({ hasAudio: false, integratedLufs: null }, { hasAudio: true, integratedLufs: -14 })).toBe(0);
  });

  it("required gain covers every limit with margin", () => {
    const g = requiredGainDb({ integratedLufs: -5, truePeakDbtp: 2, shortTermMaxLufs: -5, momentaryMaxLufs: -4 }, targetsFor("scare"));
    expect(g).toBeLessThanOrEqual(AUDIO.scareMomentaryLimitLufs - AUDIO.marginDb - -4);
    expect(requiredGainDb({ integratedLufs: -30, truePeakDbtp: -12, shortTermMaxLufs: -28, momentaryMaxLufs: -26 }, targetsFor("greeting"))).toBe(0);
  });

  it("parses ffmpeg ebur128 output", () => {
    const sample = `t: 0.1 TARGET:-23 LUFS M: -30.0 S:-120.7 I: -70.0 LUFS\nt: 3.0 TARGET:-23 LUFS M: -12.5 S: -16.2 I: -18.0 LUFS\n[Parsed_ebur128_0] Summary:\n  Integrated loudness:\n    I:         -18.0 LUFS\n  True peak:\n    Peak:       -1.2 dBFS`;
    expect(parseEbur128(sample)).toEqual({ integratedLufs: -18, truePeakDbtp: -1.2, shortTermMaxLufs: -16.2, momentaryMaxLufs: -12.5 });
    expect(parseEbur128("garbage")).toBeNull();
  });

  it("the loud fixture is attenuated to every limit", async () => {
    const before = await measureLoudness(fx("loud-scare.mp4"));
    expect(before!.truePeakDbtp).toBeGreaterThan(AUDIO.peakCapDbtp);
    const out = tmp();
    const res = await processClip(fx("loud-scare.mp4"), out, "scare");
    expect(res.hasAudio).toBe(true);
    const after = await measureLoudness(out);
    expect(violations(after!, targetsFor("scare"))).toEqual([]);
    expect(after!.truePeakDbtp).toBeLessThanOrEqual(AUDIO.peakCapDbtp);
  });
});
