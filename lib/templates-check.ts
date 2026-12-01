import fs from "node:fs";
import path from "node:path";
import { timedDurationMs } from "./cards/duration";
import { LIMITS } from "./config";
import { measureLoudness } from "./media/measure";
import { assertDecodable, probeMedia } from "./media/probe";
import { targetsFor, violations, type ClipSlot } from "./media/process";
import { OCCASION_THEMES, type TemplateManifest } from "./templates";

export interface CheckIssue {
  entry: string;
  message: string;
}

/** Tolerance between manifest metadata and the measured file. */
const DURATION_TOLERANCE_MS = 100;
const LOUDNESS_TOLERANCE = 0.6;

const CARD_THEMES = ["christmas", "halloween"];

/**
 * Validates every manifest entry: video files against their metadata (existence, decodability, duration,
 * audio limits), animated card durations, the 30 s budget with the ritual time of the occasion and mood
 * (`lib/cards/duration.ts`, the same total the server enforces; Requirements 24.3, 41.18), and the catalog rules:
 * exactly one Template per occasion and Mood, Dread videos have a scare clip, Wish videos have none (35.2).
 */
export async function checkManifest(manifest: TemplateManifest, root: string): Promise<CheckIssue[]> {
  const issues: CheckIssue[] = [];
  if (!Array.isArray(manifest.templates) || manifest.templates.length === 0) {
    return [{ entry: "manifest", message: "The manifest has no templates." }];
  }
  for (const theme of OCCASION_THEMES) {
    for (const mood of ["wish", "dread"] as const) {
      const n = manifest.templates.filter((t) => t.occasion === theme && t.mood === mood).length;
      if (n !== 1) issues.push({ entry: `${theme}-${mood}`, message: `Expected exactly one ${mood} template for ${theme}, found ${n}.` });
    }
  }
  // Several entries may share one file; probe and measure each file once.
  const seen = new Map<string, Promise<{ probe: Awaited<ReturnType<typeof probeMedia>>; m: Awaited<ReturnType<typeof measureLoudness>> | null }>>();
  const inspect = (file: string) => {
    if (!seen.has(file)) {
      seen.set(
        file,
        (async () => {
          const probe = await probeMedia(file, fs.statSync(file).size);
          await assertDecodable(file);
          return { probe, m: probe.audioCodec ? await measureLoudness(file) : null };
        })(),
      );
    }
    return seen.get(file)!;
  };
  const ids = new Set<string>();
  for (const t of manifest.templates) {
    if (ids.has(t.id)) issues.push({ entry: t.id, message: "Duplicate template id." });
    ids.add(t.id);
    if (t.kind === "card") {
      const c = t.card;
      if (!c || !CARD_THEMES.includes(c.theme)) {
        issues.push({ entry: t.id, message: `card.theme must be one of ${CARD_THEMES.join(", ")}.` });
        continue;
      }
      if (!(c.durationMs > 0)) issues.push({ entry: t.id, message: "card.durationMs must be a positive number." });
      if (t.mood === "wish" && c.transitionMs !== 0) issues.push({ entry: t.id, message: "A Wish card has no burn or scare, so card.transitionMs must be 0." });
      if (t.mood === "dread" && !(c.transitionMs > 0)) issues.push({ entry: t.id, message: "A Dread card needs card.transitionMs for the burn and the scare." });
      // The same total the server computes at publish, including the ritual for the occasion (41.18).
      const total = timedDurationMs({ mood: t.mood, occasion: t.occasion, greetingMs: c.durationMs, scareMs: c.transitionMs, kind: "card" });
      if (total > LIMITS.maxTimedDurationMs) {
        issues.push({ entry: t.id, message: `The card runs ${(total / 1000).toFixed(1)} s with the ritual, over the ${LIMITS.maxTimedDurationMs / 1000} s limit.` });
      }
      continue;
    }
    if (t.kind !== "video") {
      issues.push({ entry: (t as { id: string }).id, message: 'kind must be "video" or "card".' });
      continue;
    }
    if (t.mood === "wish" && t.scare) issues.push({ entry: `${t.id}.scare`, message: "A Wish template has no jumpscare. Remove the scare clip." });
    if (t.mood === "dread" && !t.scare) issues.push({ entry: `${t.id}.scare`, message: "Missing clip entry. A Dread video template needs a scare clip." });
    // Measured durations, so the budget check uses the real files.
    const measured: Record<ClipSlot, number> = { greeting: 0, scare: 0 };
    for (const slot of (t.mood === "dread" ? ["greeting", "scare"] : ["greeting"]) as ClipSlot[]) {
      const clip = slot === "greeting" ? t.greeting : t.scare;
      const name = `${t.id}.${slot}`;
      if (!clip) {
        if (slot === "greeting") issues.push({ entry: name, message: "Missing clip entry." });
        continue;
      }
      const file = path.join(root, clip.file);
      if (!fs.existsSync(file)) {
        issues.push({ entry: name, message: `File not found: ${clip.file}` });
        continue;
      }
      if (!clip.src.startsWith("/") || path.posix.join("public", clip.src) !== clip.file.replace(/\\/g, "/")) {
        issues.push({ entry: name, message: `src "${clip.src}" does not match file "${clip.file}". Files must live under public/.` });
      }
      try {
        const { probe, m } = await inspect(file);
        if (Math.abs(probe.durationMs - clip.durationMs) > DURATION_TOLERANCE_MS) {
          issues.push({ entry: name, message: `durationMs is ${clip.durationMs} but the file is ${probe.durationMs} ms. Update the manifest.` });
        }
        measured[slot] = probe.durationMs;
        const hasAudio = Boolean(probe.audioCodec);
        if (hasAudio !== clip.hasAudio) issues.push({ entry: name, message: `hasAudio is ${clip.hasAudio} but the file ${hasAudio ? "has" : "has no"} audio.` });
        if (hasAudio) {
          if (!m) {
            issues.push({ entry: name, message: "Loudness could not be measured. Run npm run templates:generate or process the clip." });
          } else {
            const broken = violations(m, targetsFor(slot));
            if (broken.length) issues.push({ entry: name, message: `Audio over the limit: ${broken.join("; ")}.` });
            if (clip.integratedLufs === null || Math.abs(clip.integratedLufs - m.integratedLufs) > LOUDNESS_TOLERANCE) {
              issues.push({ entry: name, message: `integratedLufs is ${clip.integratedLufs} but the file measures ${m.integratedLufs}. Update the manifest.` });
            }
          }
        }
      } catch (e) {
        issues.push({ entry: name, message: (e as Error).message });
      }
    }
    const total = timedDurationMs({ mood: t.mood, occasion: t.occasion, greetingMs: measured.greeting, scareMs: measured.scare, kind: "video" });
    if (total > LIMITS.maxTimedDurationMs) {
      issues.push({ entry: t.id, message: `The ${t.mood === "dread" ? "pair" : "clip"} runs ${(total / 1000).toFixed(1)} s with the ritual, over the ${LIMITS.maxTimedDurationMs / 1000} s limit.` });
    }
  }
  return issues;
}