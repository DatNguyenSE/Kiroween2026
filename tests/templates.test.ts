import { describe, expect, it } from "vitest";
import { checkManifest } from "@/lib/templates-check";
import { manifest } from "@/lib/templates";

describe("template manifest check (Req 24)", () => {
  it("the committed manifest matches its files", async () => {
    expect(await checkManifest(manifest, process.cwd())).toEqual([]);
  });

  it("names the entry when a duration is wrong", async () => {
    const bad = structuredClone(manifest);
    bad.templates[0].greeting.durationMs = 20_000;
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.some((i) => i.entry === "classic.greeting" && /durationMs/.test(i.message))).toBe(true);
  });

  it("names the entry when a file is missing", async () => {
    const bad = structuredClone(manifest);
    bad.templates[0].scare.file = "public/templates/missing.mp4";
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.find((i) => i.entry === "classic.scare")?.message).toMatch(/File not found/);
  });
});
