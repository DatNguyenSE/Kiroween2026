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
import { manifest, templateFor } from "../lib/templates";

async function main() {
  const input = path.join(process.cwd(), "fixtures", "loud-scare.mp4");
  if (!fs.existsSync(input)) throw new Error("fixtures/loud-scare.mp4 is missing. Run npm run fixtures:generate.");
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wd-loud-")), "out.mp4");
  const before = await measureLoudness(input);
  const res = await processClip(input, out, "scare");
  const after = res.hasAudio ? await measureLoudness(out) : null;
  // Pair with a bundled greeting that has audio. Christmas and Halloween are Animated_Cards with no clip
  // audio (carton box sprint), so when no Template has a greeting with audio the pair is the silent card
  // greeting: the Player then adds no gain, and the scare still has to meet every limit on its own.
  const withAudio = manifest.templates.find((t) => t.kind === "video" && t.greeting.hasAudio);
  const ref = withAudio ?? templateFor("christmas", "wish");
  const greeting =
    ref.kind === "video" ? { hasAudio: ref.greeting.hasAudio, integratedLufs: ref.greeting.integratedLufs } : { hasAudio: false, integratedLufs: null };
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
    pairedWithTemplateGreeting: { templateId: ref.id, greetingHasAudio: greeting.hasAudio, greetingIntegratedLufs: greeting.integratedLufs, playerScareGainDb: pairGain },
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
  console.log(`gain ${res.appliedGainDb.toFixed(1)} dB in ${res.attempts} pass(es); with the ${ref.id} greeting the player adds ${pairGain} dB`);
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
