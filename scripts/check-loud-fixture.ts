/**
 * npm run check:loud
 * Runs the deliberately loud fixture through the real media pipeline as a
 * jumpscare, prints before/after loudness, writes docs/evidence/loud-fixture.json,
 * and exits nonzero if any processed value breaks a limit (Requirement 13.8).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scareGainDb } from "../lib/audio-rules";
import { AUDIO } from "../lib/config";
import { measureLoudness } from "../lib/media/measure";
import { processClip, targetsFor, violations } from "../lib/media/process";
import { templateFor } from "../lib/templates";

async function main() {
  const input = path.join(process.cwd(), "fixtures", "loud-scare.mp4");
  if (!fs.existsSync(input)) throw new Error("fixtures/loud-scare.mp4 is missing. Run npm run fixtures:generate.");
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wd-loud-")), "out.mp4");
  const before = await measureLoudness(input);
  const res = await processClip(input, out, "scare");
  const after = res.hasAudio ? await measureLoudness(out) : null;
  const ref = templateFor("anniversary", "wish");
  if (ref.kind !== "video") throw new Error("The anniversary Wish template must be a video.");
  const greeting = ref.greeting;
  const pairGain = scareGainDb(greeting, { hasAudio: res.hasAudio, integratedLufs: after?.integratedLufs ?? null });
  const broken = after ? violations(after, targetsFor("scare")) : [];
  const report = {
    fixture: "fixtures/loud-scare.mp4",
    slot: "scare",
    measuredAt: new Date().toISOString(),
    thresholds: {
      peakCapDbtp: AUDIO.peakCapDbtp,
      shortTermLimitLufs: AUDIO.shortTermLimitLufs,
      scareMomentaryLimitLufs: AUDIO.scareMomentaryLimitLufs,
      scareOverGreetingOffsetLu: AUDIO.scareOverGreetingOffsetLu,
    },
    before,
    after,
    appliedGainDb: res.appliedGainDb,
    attempts: res.attempts,
    audioSilent: res.audioSilent,
    pairedWithTemplateGreeting: { greetingIntegratedLufs: greeting.integratedLufs, playerScareGainDb: pairGain },
    notes: res.notes,
    pass: res.audioSilent || (after !== null && broken.length === 0),
  };
  const evidence = path.join(process.cwd(), "docs", "evidence");
  fs.mkdirSync(evidence, { recursive: true });
  fs.writeFileSync(path.join(evidence, "loud-fixture.json"), JSON.stringify(report, null, 2) + "\n");
  const row = (label: string, m: typeof before) =>
    `${label.padEnd(8)} I=${m?.integratedLufs ?? "-"} LUFS  TP=${m?.truePeakDbtp ?? "-"} dBTP  S-max=${m?.shortTermMaxLufs ?? "-"} LUFS  M-max=${m?.momentaryMaxLufs ?? "-"} LUFS`;
  console.log(row("before", before));
  console.log(row("after", after));
  console.log(`gain ${res.appliedGainDb.toFixed(1)} dB in ${res.attempts} pass(es); with the template greeting the player adds ${pairGain} dB`);
  if (!report.pass) {
    console.error(`FAIL: ${broken.join("; ")}`);
    process.exit(1);
  }
  console.log(res.audioSilent ? "PASS: audio removed under the silent fallback" : "PASS: all limits met");
}

main().catch((e) => {
  console.error(`FAIL: ${(e as Error).message}`);
  process.exit(1);
});
