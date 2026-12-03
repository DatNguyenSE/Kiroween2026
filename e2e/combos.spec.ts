import { expect, test } from "@playwright/test";
import {
  apiPublish,
  apiPublishRaw,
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

// Scenario 2 (Req 27.4): the built-in/upload combinations of a Dread card. The Dread Creator has no clips
// step, so the uploads go through the same API the uploader uses; the server still checks every slot and the
// 30 s rule. No card plays its clips any more: the recipient gets the carton box (and, for Dread, the key,
// the board, the head and the hand), so the checks here are the server-side publish and media serving, and
// that the recipient flow still completes.
//
// Christmas and Halloween are the only occasions, and both built-in Templates are Animated_Cards. An
// Animated_Card is one piece (35.3), so the server refuses to mix it with an uploaded clip (`card_mix`).
// The four combinations are therefore: built-in/built-in and upload/upload publish and play; the two mixed
// ones are refused with an English message and create no card.

const playable = [
  { occasion: "christmas", g: null, s: null },
  { occasion: "halloween", g: "silent-greeting.mp4", s: "loud-scare.mp4" },
] as const;

for (const c of playable) {
  test(`Dread ${c.occasion} combo greeting=${c.g ?? "built-in"} scare=${c.s ?? "built-in"} publishes and plays through the carton`, async ({ page, browser }) => {
    test.setTimeout(180_000);
    const builtIn: ApiSlot = { kind: "template", templateId: `${c.occasion}-dread` };
    const greeting: ApiSlot = c.g ? uploadSlotInput(await apiUpload(page, "greeting", c.g)) : builtIn;
    const scare: ApiSlot = c.s ? uploadSlotInput(await apiUpload(page, "scare", c.s)) : builtIn;
    const link = await apiPublish(page, { mood: "dread", occasion: c.occasion, recipientName: "Casey", senderName: "Morgan", greeting, scare });
    const token = link.split("/c/")[1];
    // Uploaded media stays served for the published card (12.6).
    if (c.g) expect((await page.request.get(`/api/cards/${token}/media/greeting`)).status()).toBe(200);
    if (c.s) expect((await page.request.get(`/api/cards/${token}/media/scare`)).status()).toBe(200);
    const { ctx, r } = await openAsRecipient(browser, page, link);
    await openCard(r);
    // Sender "Morgan" gives the default word MORGAN: the board, the key, the card, the head, the hand anyway.
    await passDread(r, { word: "MORGAN", answer: "right" });
    expect(await playingVideos(r)).toBe(0);
    await readAfterScare(r);
    await expect(r.getByTestId("final-card")).toContainText("With love, Morgan");
    await ctx.close();
  });
}

const mixed = [
  { g: "short-greeting.webm", s: null },
  { g: null, s: "landscape-scare.mp4" },
] as const;

for (const c of mixed) {
  test(`Dread combo greeting=${c.g ?? "built-in"} scare=${c.s ?? "built-in"} is refused: an animated card is one piece (35.3)`, async ({ page }) => {
    test.skip(test.info().project.name !== "chromium-desktop", "Server rule; one project is enough.");
    test.setTimeout(150_000);
    const builtIn: ApiSlot = { kind: "template", templateId: "christmas-dread" };
    const greeting: ApiSlot = c.g ? uploadSlotInput(await apiUpload(page, "greeting", c.g)) : builtIn;
    const scare: ApiSlot = c.s ? uploadSlotInput(await apiUpload(page, "scare", c.s)) : builtIn;
    const res = await apiPublishRaw(page, { mood: "dread", occasion: "christmas", recipientName: "Casey", senderName: "Morgan", greeting, scare });
    expect(res.status(), await res.text()).toBe(400);
    const body = (await res.json()) as { error: { code?: string; message: string } };
    expect(body.error.message).toMatch(/animated card cannot be mixed with uploaded clips/i);
  });
}

// The Wish greeting clip is no longer played (the box opening replaces it), so this checks the upload, the
// processing and the publish through the Creator, that the processed clip is still served, and that the
// recipient's box opens to the final card.
test("Wish card with an uploaded greeting publishes through the Creator; the box opens to the final card", async ({ page, browser }) => {
  await fillBasics(page, { recipient: "Casey", occasion: "christmas", sender: "Morgan", mood: "wish" });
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
