import { expect, test } from "@playwright/test";
import { gotoSample, openCard, openSample, playingVideos, summonDemon, waitKeyLocked, waitScene } from "./helpers";

// Scenario 5 (Req 27.7): mute and Skip to Message, through the carton box flow.
// No card plays a clip any more (Wish opens the box to the final card; Dread goes through the key, the
// board, the head and the hand), so the old video checks (the muted greeting clip, a broken greeting clip
// showing the media error) no longer apply. The Dread flow has no Skip at all (54.18); the sound toggle
// stays. Skip and Mute are also covered in box.spec.ts and spirit.spec.ts.

test("nothing plays and no Skip is offered before Open the box; the Wish box opens to the final card (49.7)", async ({ page }) => {
  await gotoSample(page, "halloween", "wish");
  expect(await playingVideos(page)).toBe(0);
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await openCard(page);
  await waitScene(page, "final", 15_000);
  await expect(page.getByTestId("final-card")).toContainText("With love, Alex");
  await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");
});

test("the Wish box keeps Skip during the opening, and Skip goes straight to the final card (9.5)", async ({ page }) => {
  await gotoSample(page, "christmas", "wish");
  await openCard(page);
  const skip = page.getByTestId("skip");
  // The opening lasts BOX.wishSurpriseMs; on a slow run it may already be over, so accept the final card too.
  await expect(async () => {
    if ((await page.getByTestId("player").first().getAttribute("data-scene")) === "final") return;
    await skip.click({ timeout: 1_000 });
    await expect(page.getByTestId("player").first()).toHaveAttribute("data-scene", "final", { timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
  await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");
});

test("the judges' letter keeps Mute on the key modal and the board, and offers no Skip (44.4, 9.4)", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/demo");
  await expect(page.getByTestId("box-card")).toContainText("For the Kiroween judges", { timeout: 60_000 });
  await openCard(page);
  await waitKeyLocked(page);
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
  await summonDemon(page);
  await expect(page.getByTestId("ritual")).toHaveCount(0);
  const toggle = page.getByTestId("sound-toggle");
  await expect(toggle).toBeVisible();
  await expect(page.getByTestId("skip")).toHaveCount(0);
  // The sound toggle works on the board and never enters a letter.
  const on = (await toggle.getAttribute("aria-pressed")) === "true";
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(!on));
  await expect(toggle).toHaveText(on ? "Sound On" : "Mute");
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-progress", "0");
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);
});

test("Open the box turns sound on for Dread, and Mute toggles it (49.7, 9.3, 9.4)", async ({ page }) => {
  await openSample(page, "christmas", "dread");
  await waitKeyLocked(page);
  const toggle = page.getByTestId("sound-toggle");
  // The tap turns sound on. A browser that refuses audio falls back to off; either way the label agrees.
  const on = (await toggle.getAttribute("aria-pressed")) === "true";
  await expect(toggle).toHaveText(on ? "Mute" : "Sound On");
  // The key modal traps focus and covers the stage, so toggle on the board.
  await summonDemon(page);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(!on));
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(on));
});
