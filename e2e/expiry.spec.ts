import { expect, test } from "@playwright/test";
import { apiPublish, apiUpload, DAY, openCard, setClockOffset, summonDemon, uploadSlotInput } from "./helpers";

test.afterEach(async ({ page }) => setClockOffset(page, null));

// Scenario 7 (Req 27.9, 27.10): time travel past 7 days.
test("after 7 days the card and its media are gone, cleanup deletes uploads, templates and demo stay", async ({ page }) => {
  await setClockOffset(page, null);
  // The Dread Creator has no clips step any more, so the jumpscare upload goes through the uploader's API.
  // The built-in Templates are Animated_Cards, which cannot be mixed with uploads (35.3), so both slots are uploads.
  const greeting = await apiUpload(page, "greeting", "silent-greeting.mp4");
  expect(greeting.status.status).toBe("safe");
  const scare = await apiUpload(page, "scare", "landscape-scare.mp4");
  expect(scare.status.status).toBe("safe");
  const link = await apiPublish(page, {
    mood: "dread",
    occasion: "halloween",
    recipientName: "Dana",
    senderName: "Eli",
    greeting: uploadSlotInput(greeting),
    scare: uploadSlotInput(scare),
    spiritWord: "lantern",
  });
  const token = link.split("/c/")[1];
  expect((await page.request.get(`/api/cards/${token}/media/scare`)).status()).toBe(200);

  await setClockOffset(page, 7 * DAY + 1000);
  // Expiry is enforced on request, before cleanup runs.
  const card = await page.request.get(`/api/cards/${token}`);
  expect(card.status()).toBe(410);
  // The secret word never leaks from an expired card (45).
  expect(await card.text()).not.toMatch(/lantern/i);
  expect((await page.request.get(`/api/cards/${token}/media/scare`)).status()).toBe(410);
  await page.goto(link);
  await expect(page.getByTestId("expired")).toHaveText(/This surprise has expired/);
  await expect(page.getByTestId("expired").locator("a, button")).toHaveCount(0);
  await expect(page.getByTestId("spirit-board")).toHaveCount(0);
  await expect(page.getByTestId("open-box")).toHaveCount(0);

  expect((await page.request.get("/api/cron/cleanup")).status()).toBe(401);
  const run = await page.request.get("/api/cron/cleanup", { headers: { authorization: "Bearer e2e-cron-secret" } });
  expect(run.ok()).toBeTruthy();
  const report = await run.json();
  expect(report.keepAlive).toBe(true);
  expect(report.objectsDeleted.some((p: string) => p.includes("/playback."))).toBe(true);
  expect(report.objectsDeleted.every((p: string) => p.startsWith("uploads/"))).toBe(true);

  // Still expired after cleanup; template assets untouched.
  await page.goto(link);
  await expect(page.getByTestId("expired")).toBeVisible();
  expect((await page.request.get("/templates/greeting-default.mp4")).status()).toBe(200);
  expect((await page.request.get("/templates/scare-default.mp4")).status()).toBe(200);

  // The judge demo ignores the 7-day rule: the judges' letter opens on the spirit board (Requirement 44).
  await setClockOffset(page, 400 * DAY);
  await page.goto("/demo");
  await expect(page.getByTestId("box-card")).toContainText("For the Kiroween judges", { timeout: 60_000 });
  await openCard(page);
  await summonDemon(page);
  await expect(page.getByTestId("spirit-clue")).toHaveText("Spell the name of the spirit who helped build this.");
});
