import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { fillBasics, openLetter, passRitual, publish, uploadSlot, videoState, waitReady, waitScene, waitVideoPlaying } from "./helpers";

// Scenario 5 (Req 27.7): mute, skip and media failure.
// The video sound test uses the dev review page (/dev/cards, `next dev` only) with the Congrats Dread video pair,
// because the judge demo is the Christmas Dread Animated_Card (Requirement 44), which has no <video>.
test("Open Letter turns sound on, Mute and Sound On toggle it, Skip stops playback (39.1, 9.2 to 9.5)", async ({ page }) => {
  await page.goto("/dev/cards?occasion=congrats&mood=dread");
  await openLetter(page);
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
  expect((await videoState(page, "scare-video")).paused).toBe(true);
  await expect(page.getByTestId("final-card")).toContainText("With love, Alex");
});

test("the judges' letter keeps Mute and Skip to Message during the unwrap ritual, and Skip goes to the final card (41.12, 44.4)", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByTestId("sealed-letter")).toContainText("For the Kiroween judges");
  await openLetter(page);
  // Animated_Card: the letter (scene `card`), then the unwrap ritual once the letter rests.
  await waitScene(page, "card", 10_000);
  await waitScene(page, "ritual", 20_000);
  const ritual = page.getByTestId("ritual");
  await expect(ritual).toHaveAttribute("data-ritual", "unwrap");
  await expect(ritual).toHaveAttribute("data-step", "wait");
  await expect(page.getByTestId("ritual-action")).toHaveAccessibleName("Unwrap the gift");
  const toggle = page.getByTestId("sound-toggle");
  await expect(toggle).toBeVisible();
  await expect(page.getByTestId("skip")).toBeVisible();
  // The sound toggle still works while the ritual waits; it never advances the ritual.
  const on = (await toggle.getAttribute("aria-pressed")) === "true";
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", String(!on));
  await expect(toggle).toHaveText(on ? "Sound On" : "Mute");
  await expect(ritual).toHaveAttribute("data-step", "wait");
  await page.getByTestId("skip").click();
  await waitScene(page, "final", 2_000);
  await expect(page.getByTestId("ritual")).toHaveCount(0);
  await expect(page.getByTestId("final-card")).toContainText("Thank you for opening this letter");
  await expect(page.getByTestId("final-card")).toContainText("With love, the Wish & Dread team");
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
});

/**
 * Publish a card with an uploaded clip, then delete the processed file from
 * local storage so the media request really fails (works in every engine;
 * WebKit does not let Playwright intercept media requests).
 */
async function cardWithBrokenClip(page: Page, slot: "greeting" | "scare") {
  await fillBasics(page, { recipient: "Noor", occasion: "congrats", sender: "Ira" });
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
  await openLetter(page);
  // The greeting is the built-in clip; the broken jumpscare is reached through the ritual.
  await passRitual(page, { mood: "dread", timeout: 30_000 });
  await waitScene(page, "error", 30_000);
  await expect(page.getByTestId("player-error")).toContainText("could not load");
  await page.getByTestId("error-read").click();
  await waitScene(page, "final", 2_000);
});

test("a failed greeting load can continue past the broken clip to the ritual", async ({ page }) => {
  const link = await cardWithBrokenClip(page, "greeting");
  await page.goto(link);
  await openLetter(page);
  await waitScene(page, "error", 20_000);
  await page.getByTestId("error-continue").click();
  // Continue moves past the broken greeting to the ritual, then on to the jumpscare.
  await passRitual(page, { mood: "dread", timeout: 5_000 });
  await waitScene(page, "jumpscare", 10_000);
  await page.getByTestId("skip").click();
  await waitScene(page, "final", 2_000);
});
