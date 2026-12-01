import { expect, test } from "@playwright/test";
import { DAY, fillBasics, openLetter, publish, setClockOffset, uploadSlot, waitReady, waitScene } from "./helpers";

test.afterEach(async ({ page }) => setClockOffset(page, null));

// Scenario 7 (Req 27.9, 27.10): time travel past 7 days.
test("after 7 days the card and its media are gone, cleanup deletes uploads, templates and demo stay", async ({ page }) => {
  await setClockOffset(page, null);
  // Congrats is a video pair, so its jumpscare slot takes an upload on its own (Halloween Dread is an animated card).
  await fillBasics(page, { recipient: "Dana", occasion: "congrats", sender: "Eli" });
  await uploadSlot(page, "scare", "landscape-scare.mp4");
  await waitReady(page, "scare");
  const link = await publish(page);
  const token = link.split("/c/")[1];
  expect((await page.request.get(`/api/cards/${token}/media/scare`)).status()).toBe(200);

  await setClockOffset(page, 7 * DAY + 1000);
  // Expiry is enforced on request, before cleanup runs.
  expect((await page.request.get(`/api/cards/${token}`)).status()).toBe(410);
  expect((await page.request.get(`/api/cards/${token}/media/scare`)).status()).toBe(410);
  await page.goto(link);
  await expect(page.getByTestId("expired")).toHaveText(/This surprise has expired/);
  await expect(page.getByTestId("expired").locator("a, button")).toHaveCount(0);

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

  // The judge demo ignores the 7-day rule.
  await setClockOffset(page, 400 * DAY);
  await page.goto("/demo");
  await expect(page.getByTestId("sealed-letter")).toContainText("For the Kiroween judges");
  await openLetter(page);
  // The judges' letter is the Christmas Dread Animated_Card (Requirement 44): its letter plays in scene `card`.
  await waitScene(page, "card", 10_000);
  await expect(page.getByTestId("animated-card")).toBeVisible();
});
