import { expect, test } from "@playwright/test";
import { openCard, openSample, playingVideos, waitScene } from "./helpers";

// Scenario 5 (Req 27.7): mute and Skip to Message, through the gift box flow.
// Since the gift box sprint no card plays a clip (Wish opens the box to the final card, Dread opens the
// spirit board in the lid), so the old video checks (the muted state of the greeting clip, and a broken
// greeting clip showing the media error with continue and read-message controls) no longer apply and were
// removed. The sound and Skip controls are checked here on the board, and in spirit.spec.ts and box.spec.ts.

test("nothing plays and no Skip is offered before Open the box; the Wish box opens to the final card (49.7)", async ({ page }) => {
  await page.goto("/dev/cards?occasion=congrats&mood=wish");
  await expect(page.getByTestId("gift-box")).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  expect(await playingVideos(page)).toBe(0);
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await openCard(page);
  await waitScene(page, "final", 15_000);
  await expect(page.getByTestId("final-card")).toContainText("With love, Alex");
  await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");
});

test("the judges' letter keeps Mute and Skip to Message on the spirit board, and Skip goes to the final card (44.4, 9.5)", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByTestId("box-card")).toContainText("For the Kiroween judges", { timeout: 60_000 });
  await openCard(page);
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
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-misses", "0");
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-state", /^(asking|drifting)$/);
  await page.getByTestId("skip").click();
  await waitScene(page, "final", 2_000);
  await expect(page.getByTestId("spirit-board")).toHaveCount(0);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);
  await expect(page.getByTestId("final-card")).toContainText("Thank you for opening this letter");
  await expect(page.getByTestId("final-card")).toContainText("With love, the Wish & Dread team");
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
});

test("Open the box turns sound on for the Dread board, and Mute toggles it (49.7, 9.3, 9.4)", async ({ page }) => {
  await openSample(page, "christmas", "dread");
  await waitScene(page, "board", 15_000);
  const toggle = page.getByTestId("sound-toggle");
  // The tap turns sound on. A browser that refuses audio falls back to off; either way the label agrees.
  const on = (await toggle.getAttribute("aria-pressed")) === "true";
  await expect(toggle).toHaveText(on ? "Mute" : "Sound On");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(!on));
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(on));
});
