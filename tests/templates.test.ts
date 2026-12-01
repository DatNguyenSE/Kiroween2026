import { describe, expect, it } from "vitest";
import { checkManifest } from "@/lib/templates-check";
import { manifest, templateFor, themeOf } from "@/lib/templates";

describe("template manifest check (Req 24)", () => {
  it("the committed manifest matches its files", async () => {
    expect(await checkManifest(manifest, process.cwd())).toEqual([]);
  });

  it("names the entry when a duration is wrong", async () => {
    const bad = structuredClone(manifest);
    const t = bad.templates.find((x) => x.id === "congrats-dread");
    if (t?.kind !== "video") throw new Error("expected a video template");
    t.greeting.durationMs = 20_000;
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.some((i) => i.entry === "congrats-dread.greeting" && /durationMs/.test(i.message))).toBe(true);
  });

  it("names the entry when a file is missing", async () => {
    const bad = structuredClone(manifest);
    const t = bad.templates.find((x) => x.id === "congrats-dread");
    if (t?.kind !== "video") throw new Error("expected a video template");
    t.scare!.file = "public/templates/missing.mp4";
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.find((i) => i.entry === "congrats-dread.scare")?.message).toMatch(/File not found/);
  });
  it("enforces one template per occasion and mood, and the card rules (Req 35, 36)", async () => {
    const bad = structuredClone(manifest);
    bad.templates = bad.templates.filter((x) => x.id !== "christmas-dread");
    const w = bad.templates.find((x) => x.id === "christmas-wish");
    if (w?.kind !== "card") throw new Error("expected a card template");
    w.card.transitionMs = 500;
    const wv = bad.templates.find((x) => x.id === "congrats-wish");
    const dv = bad.templates.find((x) => x.id === "congrats-dread");
    if (wv?.kind !== "video" || dv?.kind !== "video") throw new Error("expected video templates");
    wv.scare = dv.scare;
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.some((i) => i.entry === "christmas-dread" && /exactly one/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.entry === "christmas-wish" && /transitionMs must be 0/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.entry === "congrats-wish.scare" && /no jumpscare/.test(i.message))).toBe(true);
  });

  it("counts the ritual in the 30 s budget, like the server (Req 41.18)", async () => {
    const bad = structuredClone(manifest);
    const d = bad.templates.find((x) => x.id === "halloween-dread");
    const w = bad.templates.find((x) => x.id === "christmas-wish");
    if (d?.kind !== "card" || w?.kind !== "card") throw new Error("expected card templates");
    // 29.0 s without the ritual, 30.5 s with the fake-out.
    d.card.durationMs = 23_000;
    d.card.transitionMs = 6_000;
    // 29.0 s without the ritual, 31.5 s with the reward.
    w.card.durationMs = 29_000;
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.find((i) => i.entry === "halloween-dread")?.message).toMatch(/30\.5 s with the ritual, over the 30 s limit/);
    expect(issues.find((i) => i.entry === "christmas-wish")?.message).toMatch(/31\.5 s with the ritual/);
  });
});

describe("occasion themes (Req 35)", () => {
  it("custom and removed or unknown occasions fall back to the Congrats look", () => {
    expect(themeOf("christmas")).toBe("christmas");
    expect(themeOf("halloween")).toBe("halloween");
    expect(themeOf("congrats")).toBe("congrats");
    expect(themeOf("custom")).toBe("congrats");
    // Old card rows and stale clients may still send a removed occasion.
    for (const old of ["birthday", "anniversary", "", "nonsense"]) expect(themeOf(old)).toBe("congrats");
    expect(templateFor("birthday" as never, "dread").id).toBe("congrats-dread");
    expect(templateFor("custom", "wish").id).toBe("congrats-wish");
  });
});
