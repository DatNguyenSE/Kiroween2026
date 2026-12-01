import { expect, test } from "@playwright/test";
import { fillBasics, openLetter, openAsRecipient, passRitual, publish, uploadSlot, waitReady, waitScene } from "./helpers";

// Scenario 2 (Req 27.4): every built-in/upload combination publishes and plays,
// with the Congrats ritual (popper) between the greeting and the jumpscare (Requirement 41).
const combos = [
  { g: null, s: null },
  { g: "short-greeting.webm", s: null },
  { g: null, s: "landscape-scare.mp4" },
  { g: "silent-greeting.mp4", s: "loud-scare.mp4" },
] as const;

for (const c of combos) {
  test(`combo greeting=${c.g ?? "built-in"} scare=${c.s ?? "built-in"}`, async ({ page, browser }) => {
    await fillBasics(page, { recipient: "Casey", occasion: "congrats", sender: "Morgan" });
    if (c.g) await uploadSlot(page, "greeting", c.g);
    if (c.s) await uploadSlot(page, "scare", c.s);
    if (c.g) await waitReady(page, "greeting");
    if (c.s) await waitReady(page, "scare");
    if (c.g) await expect(page.getByTestId("greeting-status")).toHaveAttribute("data-phase", "safe");
    if (c.s) await expect(page.getByTestId("scare-status")).toHaveAttribute("data-phase", "safe");
    const link = await publish(page);
    const { ctx, r } = await openAsRecipient(browser, page, link);
    await openLetter(r);
    await waitScene(r, "greeting", 5_000);
    const g = r.getByTestId("greeting-video");
    await expect.poll(async () => g.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 15_000 }).toBeGreaterThan(0.3);
    if (c.g) expect(await g.evaluate((v: HTMLVideoElement) => v.currentSrc)).toContain("/api/cards/");
    await passRitual(r, { mood: "dread", timeout: 30_000 });
    await waitScene(r, "jumpscare", 10_000);
    const s = r.getByTestId("scare-video");
    await expect.poll(async () => s.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 15_000 }).toBeGreaterThan(0.2);
    if (c.s) expect(await s.evaluate((v: HTMLVideoElement) => v.currentSrc)).toContain("/api/cards/");
    await waitScene(r, "final", 20_000);
    await ctx.close();
  });
}
