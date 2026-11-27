import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { fillBasics, publish, uploadSlot, videoState, waitReady, waitScene } from "./helpers";

// Scenario 5 (Req 27.7): mute, skip and media failure.
test("starts muted, Sound On and Mute work, Skip stops playback", async ({ page }) => {
  await page.goto("/demo");
  await page.getByTestId("open-letter").click();
  await waitScene(page, "greeting", 5_000);
  expect((await videoState(page, "greeting-video")).muted).toBe(true);
  const toggle = page.getByTestId("sound-toggle");
  await expect(toggle).toHaveText("Sound On");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  expect((await videoState(page, "greeting-video")).muted).toBe(false);
  await toggle.click();
  expect((await videoState(page, "greeting-video")).muted).toBe(true);
  await page.getByTestId("skip").click();
  await waitScene(page, "final", 2_000);
  expect((await videoState(page, "greeting-video")).paused).toBe(true);
  expect((await videoState(page, "scare-video")).paused).toBe(true);
  await expect(page.getByTestId("final-card")).toContainText("Five years");
});

/**
 * Publish a card with an uploaded clip, then delete the processed file from
 * local storage so the media request really fails (works in every engine;
 * WebKit does not let Playwright intercept media requests).
 */
async function cardWithBrokenClip(page: Page, slot: "greeting" | "scare") {
  await fillBasics(page, { recipient: "Noor", occasion: "birthday", sender: "Ira" });
  const done = page.waitForResponse((r) => r.url().endsWith("/api/uploads/complete") && r.status() === 200, { timeout: 90_000 });
  await uploadSlot(page, slot, slot === "greeting" ? "silent-greeting.mp4" : "landscape-scare.mp4");
  const body = await (await done).json();
  await waitReady(page, slot);
  const link = await publish(page);
  const dir = path.join(process.cwd(), ".local-storage", "e2e", "uploads", body.assetId);
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f));
  return link;
}

test("a failed jumpscare load offers Continue and Read the message", async ({ page }) => {
  const link = await cardWithBrokenClip(page, "scare");
  await page.goto(link);
  await page.getByTestId("open-letter").click();
  await waitScene(page, "error", 30_000);
  await expect(page.getByTestId("player-error")).toContainText("could not load");
  await page.getByTestId("error-read").click();
  await waitScene(page, "final", 2_000);
});

test("a failed greeting load can continue past the broken clip", async ({ page }) => {
  const link = await cardWithBrokenClip(page, "greeting");
  await page.goto(link);
  await page.getByTestId("open-letter").click();
  await waitScene(page, "error", 20_000);
  await page.getByTestId("error-continue").click();
  await waitScene(page, "jumpscare", 5_000);
  await page.getByTestId("skip").click();
  await waitScene(page, "final", 2_000);
});
