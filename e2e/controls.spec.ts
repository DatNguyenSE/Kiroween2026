import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { fillBasics, openLetter, openSample, passRitual, publish, uploadSlot, videoState, waitReady, waitScene, waitVideoPlaying } from "./helpers";

// Scenario 5 (Req 27.7): mute, skip and media failure.
// Only Wish cards play clips now (Dread cards open on the spirit board), so the video sound and media failure
// checks use Wish Congrats cards. The Dread controls are covered here on the board and in spirit.spec.ts.
test("Open Letter turns sound on, Mute and Sound On toggle it, Skip stops playback (39.1, 9.2 to 9.5)", async ({ page }) => {
  await openSample(page, "congrats", "wish");
  await waitScene(page, "greeting", 10_000);
  await waitVideoPlaying(page, "greeting-video");
  const toggle = page.getByTestId("sound-toggle");
  // The Open Letter tap turns sound on (39.1). A browser that refuses audible autoplay falls back to muted,
  // and the toggle then offers Sound On. Either way the label and the video agree.
  const on = (await toggle.getAttribute("aria-pressed")) === "true";
  await expect(toggle).toHaveText(on ? "Mute" : "Sound On");
  expect((await videoState(page, "greeting-video")).muted).toBe(!on);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(!on));
  expect((await videoState(page, "greeting-video")).muted).toBe(on);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(on));
  expect((await videoState(page, "greeting-video")).muted).toBe(!on);
  await page.getByTestId("skip").click();
  await waitScene(page, "final", 2_000);
  expect((await videoState(page, "greeting-video")).paused).toBe(true);
  await expect(page.getByTestId("final-card")).toContainText("With love, Alex");
  await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");
});

test("the judges' letter keeps Mute and Skip to Message on the spirit board, and Skip goes to the final card (44.4, 9.5)", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByTestId("sealed-letter")).toContainText("For the Kiroween judges");
  await openLetter(page);
  await waitScene(page, "board", 15_000);
  await expect(page.getByTestId("ritual")).toHaveCount(0);
  const toggle = page.getByTestId("sound-toggle");
  await expect(toggle).toBeVisible();
  await expect(page.getByTestId("skip")).toBeVisible();
  // The sound toggle works on the board and never answers it.
  const on = (await toggle.getAttribute("aria-pressed")) === "true";
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(!on));
  await expect(toggle).toHaveText(on ? "Sound On" : "Mute");
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-progress", "0");
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-state", /^(asking|drifting)$/);
  await page.getByTestId("skip").click();
  await waitScene(page, "final", 2_000);
  await expect(page.getByTestId("spirit-board")).toHaveCount(0);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);
  await expect(page.getByTestId("final-card")).toContainText("Thank you for opening this letter");
  await expect(page.getByTestId("final-card")).toContainText("With love, the Wish & Dread team");
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
});

/**
 * Publish a Wish card with an uploaded greeting, then delete the processed file from local storage so the
 * media request really fails (works in every engine; WebKit does not let Playwright intercept media requests).
 */
async function wishCardWithBrokenGreeting(page: Page) {
  await fillBasics(page, { recipient: "Noor", occasion: "congrats", sender: "Ira", mood: "wish" });
  const done = page.waitForResponse((r) => r.url().endsWith("/api/uploads/complete") && r.status() === 200, { timeout: 90_000 });
  await uploadSlot(page, "greeting", "silent-greeting.mp4");
  const body = await (await done).json();
  await waitReady(page, "greeting");
  const link = await publish(page);
  const dir = path.join(process.cwd(), ".local-storage", "e2e", "uploads", body.assetId);
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f));
  return link;
}

test("a failed clip load offers Read the message, which shows the final card (9.6, 9.7)", async ({ page }) => {
  const link = await wishCardWithBrokenGreeting(page);
  await page.goto(link);
  await openLetter(page);
  await waitScene(page, "error", 20_000);
  await expect(page.getByTestId("player-error")).toContainText("could not load");
  await page.getByTestId("error-read").click();
  await waitScene(page, "final", 2_000);
});

test("a failed clip load can continue past the broken clip to the ritual and the ending (9.6)", async ({ page }) => {
  const link = await wishCardWithBrokenGreeting(page);
  await page.goto(link);
  await openLetter(page);
  await waitScene(page, "error", 20_000);
  await page.getByTestId("error-continue").click();
  // Continue moves past the broken greeting to the Wish ritual, then the reward and the final card.
  await passRitual(page, { mood: "wish", timeout: 10_000 });
  await waitScene(page, "final", 15_000);
});
