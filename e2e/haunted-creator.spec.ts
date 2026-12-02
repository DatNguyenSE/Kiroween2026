import { expect, test, type Page } from "@playwright/test";
import { ghostTwin } from "../lib/cards/ghost";
import { CREATOR } from "../lib/config";
import { fillBasics, goToStep } from "./helpers";

/**
 * The haunted Dread Creator (Requirement 43) and the Ghost_Text line (42.5). Wish keeps its plain
 * publish button and shows no Ghost_Text (43.12, 42.7).
 */

async function sealStep(page: Page, mood: "wish" | "dread" = "dread") {
  await fillBasics(page, { recipient: "Sam", mood });
  await goToStep(page, "seal");
  return page.getByTestId("publish");
}

test("holding the seal publishes a Dread card (43.1)", async ({ page }) => {
  const button = await sealStep(page);
  await expect(button).toHaveAccessibleName("Seal & publish");
  await button.click({ delay: CREATOR.holdToSealMs + 300 });
  await expect(page.getByTestId("share-panel")).toBeVisible();
});

test("a short click asks to keep holding, and a second click publishes (43.2, 43.3)", async ({ page }) => {
  const button = await sealStep(page);
  await button.click();
  await expect(page.getByTestId("seal-hint")).toContainText("Keep holding to seal");
  await expect(page.getByTestId("hold-to-seal")).toHaveAttribute("data-phase", "released");
  await expect(page.getByTestId("share-panel")).toHaveCount(0);
  await expect(button).toHaveAccessibleName("Seal & publish");
  await button.click();
  await expect(page.getByTestId("share-panel")).toBeVisible();
});

test("Enter on the seal publishes at once (43.4)", async ({ page }) => {
  const button = await sealStep(page);
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("share-panel")).toBeVisible();
});

test("the Ghost_Text follows the opening text in the Dread Creator (42.5)", async ({ page }) => {
  await fillBasics(page, { recipient: "Sam", occasion: "christmas", mood: "dread" });
  const line = page.getByTestId("ghost-twin");
  await expect(line).toBeVisible();
  await expect(line).toHaveAttribute("aria-live", "polite");

  const first = "Merry Christmas, Sam! Love you always.";
  await page.getByTestId("opening-text").fill(first);
  await expect(line).toContainText(ghostTwin(first, "christmas", "Sam"));

  const second = "Happy holidays, Sam. Sweet dreams.";
  await page.getByTestId("opening-text").fill(second);
  await expect(line).toContainText(ghostTwin(second, "christmas", "Sam"));
  await expect(line).not.toContainText(ghostTwin(first, "christmas", "Sam"));
});

test("the Dread words step asks for the secret word and clue, and the Dread Creator has no clips step (45)", async ({ page }) => {
  await fillBasics(page, { recipient: "Sam", occasion: "christmas", sender: "Alex", mood: "dread" });
  await expect(page.getByTestId("creator")).toHaveAttribute("data-step", "words");
  await expect(page.getByTestId("spirit-word")).toBeVisible();
  await expect(page.getByTestId("spirit-clue-input")).toBeVisible();
  await page.getByTestId("spirit-word").fill("Noël");
  await page.getByTestId("spirit-clue-input").fill("What we sing in December.");
  // Next from the words step skips the clips and lands on the style step.
  await page.getByTestId("step-next").click();
  await expect(page.getByTestId("creator")).toHaveAttribute("data-step", "style");
  await expect(page.getByTestId("slot-greeting")).toHaveCount(0);
  await expect(page.getByTestId("slot-scare")).toHaveCount(0);
  await goToStep(page, "seal");
  await expect(page.getByTestId("preview-jumpscare")).toBeVisible();
  await expect(page.getByTestId("preview-full")).toBeVisible();
});

test("Wish keeps a plain publish button and shows no Ghost_Text (43.12)", async ({ page }) => {
  await fillBasics(page, { recipient: "Sam", mood: "wish" });
  await expect(page.getByTestId("ghost-twin")).toHaveCount(0);
  // Wish cards have no spirit board (45).
  await expect(page.getByTestId("spirit-word")).toHaveCount(0);
  await expect(page.getByTestId("spirit-clue-input")).toHaveCount(0);
  await goToStep(page, "seal");
  await expect(page.getByTestId("hold-to-seal")).toHaveCount(0);
  const button = page.getByTestId("publish");
  await expect(button).toHaveText("Seal & publish");
  await button.click();
  await expect(page.getByTestId("share-panel")).toBeVisible();
});
