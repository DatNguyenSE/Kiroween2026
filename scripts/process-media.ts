/**
 * Run the upload pipeline on a local file (same code as the server):
 *   npm run process:media -- <input> <output.mp4> [greeting|scare]
 * Prints the probe result and before/after loudness.
 */
import { processClip, type ClipSlot } from "../lib/media/process";

async function main() {
  const [input, output, slotArg] = process.argv.slice(2);
  if (!input || !output) {
    console.error("Usage: npm run process:media -- <input> <output.mp4> [greeting|scare]");
    process.exit(2);
  }
  const slot: ClipSlot = slotArg === "greeting" ? "greeting" : "scare";
  const r = await processClip(input, output, slot);
  console.log(JSON.stringify({ slot, probe: r.probe, hasAudio: r.hasAudio, audioSilent: r.audioSilent, before: r.input, after: r.output, appliedGainDb: r.appliedGainDb, notes: r.notes }, null, 2));
}

main().catch((e) => {
  console.error(`Rejected: ${(e as Error).message}`);
  process.exit(1);
});
