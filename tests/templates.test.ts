import { describe, expect, it } from "vitest";
import { checkManifest } from "@/lib/templates-check";
import { manifest } from "@/lib/templates";

describe("template manifest check (Req 24)", () => {
  it("the committed manifest matches its files", async () => {
    expect(await checkManifest(manifest, process.cwd())).toEqual([]);
  });

  it("names the entry when a duration is wrong", async () => {
    const bad = structuredClone(manifest);
    const t = bad.templates.find((x) => x.id === "anniversary-dread");
    if (t?.kind !== "video") throw new Error("expected a video template");
    t.greeting.durationMs = 20_000;
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.some((i) => i.entry === "anniversary-dread.greeting" && /durationMs/.test(i.message))).toBe(true);
  });

  it("names the entry when a file is missing", async () => {
    const bad = structuredClone(manifest);
    const t = bad.templates.find((x) => x.id === "anniversary-dread");
    if (t?.kind !== "video") throw new Error("expected a video template");
    t.scare!.file = "public/templates/missing.mp4";
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.find((i) => i.entry === "anniversary-dread.scare")?.message).toMatch(/File not found/);
  });
  it("enforces one template per occasion and mood, and the card rules (Req 35, 36)", async () => {
    const bad = structuredClone(manifest);
    bad.templates = bad.templates.filter((x) => x.id !== "christmas-dread");
    const w = bad.templates.find((x) => x.id === "christmas-wish");
    if (w?.kind !== "card") throw new Error("expected a card template");
    w.card.transitionMs = 500;
    const wv = bad.templates.find((x) => x.id === "birthday-wish");
    const dv = bad.templates.find((x) => x.id === "birthday-dread");
    if (wv?.kind !== "video" || dv?.kind !== "video") throw new Error("expected video templates");
    wv.scare = dv.scare;
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.some((i) => i.entry === "christmas-dread" && /exactly one/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.entry === "christmas-wish" && /transitionMs must be 0/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.entry === "birthday-wish.scare" && /no jumpscare/.test(i.message))).toBe(true);
  });
});
