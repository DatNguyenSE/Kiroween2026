import { expect, test } from "@playwright/test";
import {
  apiPublish,
  apiUpload,
  fillBasics,
  openAsRecipient,
  openLetter,
  passRitual,
  passSpirit,
  playingVideos,
  publish,
  readAfterScare,
  uploadSlotInput,
  uploadSlot,
  waitHand,
  waitReady,
  waitScene,
  type ApiSlot,
} from "./helpers";

// Scenario 2 (Req 27.4): every built-in/upload combination of a Dread card publishes. The Dread Creator no
// longer has a clips step and Dread cards no longer play their clips (spirit board sprint), so the uploads go
// through the same API the uploader uses, the server still checks every slot and the 30 s rule, and the
// recipient gets the spirit board. Uploaded playback is checked on a Wish card, which still plays its clip.
const combos = [
  { g: null, s: null },
  { g: "short-greeting.webm", s: null },
  { g: null, s: "landscape-scare.mp4" },
  { g: "silent-greeting.mp4", s: "loud-scare.mp4" },
] as const;

for (const c of combos) {
  test(`Dread combo greeting=${c.g ?? "built-in"} scare=${c.s ?? "built-in"} publishes and opens on the spirit board`, async ({ page, browser }) => {
    const greeting: ApiSlot = c.g ? uploadSlotInput(await apiUpload(page, "greeting", c.g)) : { kind: "template", templateId: "congrats-dread" };
    const scare: ApiSlot = c.s ? uploadSlotInput(await apiUpload(page, "scare", c.s)) : { kind: "template", templateId: "congrats-dread" };
    const link = await apiPublish(page, { mood: "dread", occasion: "congrats", recipientName: "Casey", senderName: "Morgan", greeting, scare });
    const token = link.split("/c/")[1];
    // Uploaded media stays served for the published card (12.6).
    if (c.g) expect((await page.request.get(`/api/cards/${token}/media/greeting`)).status()).toBe(200);
    if (c.s) expect((await page.request.get(`/api/cards/${token}/media/scare`)).status()).toBe(200);

    const { ctx, r } = await openAsRecipient(browser, page, link);
    await openLetter(r);
    // Sender "Morgan" gives the default word MORGAN.
    await passSpirit(r, { answer: "wrong", word: "MORGAN" });
    expect(await playingVideos(r)).toBe(0);
    await waitHand(r, "wrong");
    await readAfterScare(r);
    await expect(r.getByTestId("final-card")).toContainText("With love, Morgan");
    await ctx.close();
  });
}

test("Wish card with an uploaded greeting publishes through the Creator and plays the processed clip", async ({ page, browser }) => {
  await fillBasics(page, { recipient: "Casey", occasion: "congrats", sender: "Morgan", mood: "wish" });
  await uploadSlot(page, "greeting", "short-greeting.webm");
  await waitReady(page, "greeting");
  await expect(page.getByTestId("greeting-status")).toHaveAttribute("data-phase", "safe");
  const link = await publish(page);
  const { ctx, r } = await openAsRecipient(browser, page, link);
  await openLetter(r);
  await waitScene(r, "greeting", 5_000);
  const g = r.getByTestId("greeting-video");
  await expect.poll(async () => g.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 15_000 }).toBeGreaterThan(0.3);
  expect(await g.evaluate((v: HTMLVideoElement) => v.currentSrc)).toContain("/api/cards/");
  await passRitual(r, { mood: "wish", timeout: 30_000 });
  await waitScene(r, "final", 20_000);
  await ctx.close();
});
