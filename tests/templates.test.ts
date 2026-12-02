import { describe, expect, it } from "vitest";
import { checkManifest } from "@/lib/templates-check";
import { manifest, templateFor, themeOf, type TemplateManifest, type VideoTemplate } from "@/lib/templates";
/**
 * Every bundled Template is an Animated_Card now (Christmas and Halloween only). The video rules are still
 * checked for future clips, so these tests add a video pair built from the clips that stay on disk.
 */
const clip = (file: string, durationMs: number, m: [number, number, number, number]) => ({
  label: file,
  file: `public/templates/${file}`,
  src: `/templates/${file}`,
  durationMs,
  hasAudio: true,
  integratedLufs: m[0],
  truePeakDbtp: m[1],
  shortTermMaxLufs: m[2],
  momentaryMaxLufs: m[3],
});
function withVideoPair(): TemplateManifest {
  const m = structuredClone(manifest);
  // Same theme as an existing pair would break the one-per-occasion rule, so the pair replaces Halloween.
  m.templates = m.templates.filter((t) => t.occasion !== "halloween");
  const greeting = clip("congrats-greeting.mp4", 7013, [-19, -8.4, -18.1, -17.4]);
  const scare = clip("congrats-scare.mp4", 4018, [-20.2, -2.4, -18.8, -11.7]);
  const base = { occasion: "halloween" as const, kind: "video" as const, label: "Video pair", license: "test" };
  const wish: VideoTemplate = { ...base, id: "video-wish", mood: "wish", greeting };
  const dread: VideoTemplate = { ...base, id: "video-dread", mood: "dread", greeting: structuredClone(greeting), scare };
  m.templates.push(wish, dread);
  return m;
}
const video = (m: TemplateManifest, id: string): VideoTemplate => {
  const t = m.templates.find((x) => x.id === id);
  if (t?.kind !== "video") throw new Error("expected a video template");
  return t;
};
describe("template manifest check (Req 24)", () => {
  it("the committed manifest matches its files", async () => {
    expect(await checkManifest(manifest, process.cwd())).toEqual([]);
  });

  it("a valid video pair passes", async () => {
    expect(await checkManifest(withVideoPair(), process.cwd())).toEqual([]);
  });
  it("names the entry when a duration is wrong", async () => {
    const bad = withVideoPair();
    video(bad, "video-dread").greeting.durationMs = 20_000;
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.some((i) => i.entry === "video-dread.greeting" && /durationMs/.test(i.message))).toBe(true);
  });
  it("names the entry when a file is missing", async () => {
    const bad = withVideoPair();
    video(bad, "video-dread").scare!.file = "public/templates/missing.mp4";
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.find((i) => i.entry === "video-dread.scare")?.message).toMatch(/File not found/);
  });
  it("enforces one template per occasion and mood, and the card rules (Req 35, 36)", async () => {
    const bad = withVideoPair();
    bad.templates = bad.templates.filter((x) => x.id !== "christmas-dread");
    const w = bad.templates.find((x) => x.id === "christmas-wish");
    if (w?.kind !== "card") throw new Error("expected a card template");
    w.card.transitionMs = 500;
    video(bad, "video-wish").scare = video(bad, "video-dread").scare;
    const issues = await checkManifest(bad, process.cwd());
    expect(issues.some((i) => i.entry === "christmas-dread" && /exactly one/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.entry === "christmas-wish" && /transitionMs must be 0/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.entry === "video-wish.scare" && /no jumpscare/.test(i.message))).toBe(true);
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
  it("only Christmas and Halloween have Templates", () => {
    expect(new Set(manifest.templates.map((t) => t.occasion))).toEqual(new Set(["christmas", "halloween"]));
  });
  it("removed or unknown occasions fall back to the Halloween look", () => {
    expect(themeOf("christmas")).toBe("christmas");
    expect(themeOf("halloween")).toBe("halloween");
    // Old card rows and stale clients may still send a removed occasion.
    for (const old of ["congrats", "custom", "birthday", "anniversary", "", "nonsense", "__proto__"]) expect(themeOf(old)).toBe("halloween");
    expect(templateFor("congrats", "dread").id).toBe("halloween-dread");
    expect(templateFor("custom", "wish").id).toBe("halloween-wish");
  });
});
