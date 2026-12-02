import { expect, test } from "@playwright/test";
import {
  apiPublish,
  apiUpload,
  fillBasics,
  openAsRecipient,
  openCard,
  passDread,
  playingVideos,
  publish,
  readAfterScare,
  uploadSlotInput,
  uploadSlot,
  waitReady,
  waitScene,
  type ApiSlot,
} from "./helpers";

// Scenario 2 (Req 27.4): every built-in/upload combination of a Dread card publishes. The Dread Creator has
// no clips step, so the uploads go through the same API the uploader uses; the server still checks every
// slot and the 30 s rule. No card plays its clips any more: the recipient gets the wooden box (and, for
// Dread, the key, the demon's board and the hand), so the checks here are the server-side publish and media
// serving, and that the recipient flow still completes.
const combos = [
  { g: null, s: null },
  { g: "short-greeting.webm", s: null },
  { g: null, s: "landscape-scare.mp4" },
  { g: "silent-greeting.mp4", s: "loud-scare.mp4" },
] as const;

for (const c of combos) {
  test(`Dread combo greeting=${c.g ?? "built-in"} scare=${c.s ?? "built-in"} publishes and plays through the wooden box`, async ({ page, browser }) => {
    test.setTimeout(150_000);
    const greeting: ApiSlot = c.g ? uploadSlotInput(await apiUpload(page, "greeting", c.g)) : { kind: "template", templateId: "congrats-dread" };
    const scare: ApiSlot = c.s ? uploadSlotInput(await apiUpload(page, "scare", c.s)) : { kind: "template", templateId: "congrats-dread" };
    const link = await apiPublish(page, { mood: "dread", occasion: "congrats", recipientName: "Casey", senderName: "Morgan", greeting, scare });
    const token = link.split("/c/")[1];
    // Uploaded media stays served for the published card (12.6).
    if (c.g) expect((await page.request.get(`/api/cards/${token}/media/greeting`)).status()).toBe(200);
    if (c.s) expect((await page.request.get(`/api/cards/${token}/media/scare`)).status()).toBe(200);

    const { ctx, r } = await openAsRecipient(browser, page, link);
    await openCard(r);
    // Sender "Morgan" gives the default word MORGAN: the board, the key, the lid, the hand anyway.
    await passDread(r, { word: "MORGAN", answer: "right" });
    expect(await playingVideos(r)).toBe(0);
    await readAfterScare(r);
    await expect(r.getByTestId("final-card")).toContainText("With love, Morgan");
    await ctx.close();
  });
}

// The Wish greeting clip is no longer played (the box opening replaces it), so this checks the upload, the
// processing and the publish through the Creator, that the processed clip is still served, and that the
// recipient's box opens to the final card.
test("Wish card with an uploaded greeting publishes through the Creator; the box opens to the final card", async ({ page, browser }) => {
  await fillBasics(page, { recipient: "Casey", occasion: "congrats", sender: "Morgan", mood: "wish" });
  await uploadSlot(page, "greeting", "short-greeting.webm");
  await waitReady(page, "greeting");
  await expect(page.getByTestId("greeting-status")).toHaveAttribute("data-phase", "safe");
  const link = await publish(page);
  const token = link.split("/c/")[1];
  expect((await page.request.get(`/api/cards/${token}/media/greeting`)).status()).toBe(200);
  const { ctx, r } = await openAsRecipient(browser, page, link);
  await openCard(r);
  await waitScene(r, "final", 20_000);
  expect(await playingVideos(r)).toBe(0);
  await expect(r.getByTestId("final-card")).toContainText("Morgan");
  await expect(r.getByTestId("prank-cta")).toHaveText("Make your own card");
  await ctx.close();
});
