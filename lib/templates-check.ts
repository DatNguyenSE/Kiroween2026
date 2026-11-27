import fs from "node:fs";
import path from "node:path";
import { LIMITS } from "./config";
import { measureLoudness } from "./media/measure";
import { assertDecodable, probeMedia } from "./media/probe";
import { targetsFor, violations, type ClipSlot } from "./media/process";
import type { TemplateManifest } from "./templates";

export interface CheckIssue {
  entry: string;
  message: string;
}

/** Tolerance between manifest metadata and the measured file. */
const DURATION_TOLERANCE_MS = 100;
const LOUDNESS_TOLERANCE = 0.6;

/**
 * Validates every manifest entry against the real file: existence,
 * decodability, duration, audio limits and the 30 s budget (Requirement 24.3).
 */
export async function checkManifest(manifest: TemplateManifest, root: string): Promise<CheckIssue[]> {
  const issues: CheckIssue[] = [];
  if (!Array.isArray(manifest.templates) || manifest.templates.length === 0) {
    return [{ entry: "manifest", message: "The manifest has no templates." }];
  }
  for (const t of manifest.templates) {
    let total = LIMITS.transitionAddedMs;
    for (const slot of ["greeting", "scare"] as ClipSlot[]) {
      const clip = t[slot];
      const name = `${t.id}.${slot}`;
      if (!clip) {
        issues.push({ entry: name, message: "Missing clip entry." });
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
        const probe = await probeMedia(file, fs.statSync(file).size);
        await assertDecodable(file);
        if (Math.abs(probe.durationMs - clip.durationMs) > DURATION_TOLERANCE_MS) {
          issues.push({ entry: name, message: `durationMs is ${clip.durationMs} but the file is ${probe.durationMs} ms. Update the manifest.` });
        }
        total += probe.durationMs;
        const hasAudio = Boolean(probe.audioCodec);
        if (hasAudio !== clip.hasAudio) issues.push({ entry: name, message: `hasAudio is ${clip.hasAudio} but the file ${hasAudio ? "has" : "has no"} audio.` });
        if (hasAudio) {
          const m = await measureLoudness(file);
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
    if (total > LIMITS.maxTimedDurationMs) {
      issues.push({ entry: t.id, message: `The pair runs ${(total / 1000).toFixed(1)} s, over the ${LIMITS.maxTimedDurationMs / 1000} s limit.` });
    }
  }
  return issues;
}
