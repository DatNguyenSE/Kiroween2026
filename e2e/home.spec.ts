import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Requirement 30 (home): `/` opens on the host holding two letters. The picked letter's look
// spreads from that letter over the page, then the page tells what Wish & Dread does in that voice.

const wash = (page: Page) => page.getByTestId("mood-wash");

async function openHome(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("card-wish")).toBeVisible();
  // Let the entry motion settle, so measured positions are final.
  await page
    .getByTestId("card-wish")
    .evaluate((el) => Promise.all((el.closest(".mood-scene")?.getAnimations() ?? []).map((a) => a.finished)).then(() => undefined));
}

async function finishSpread(page: Page) {
  await wash(page).evaluate((el) => {
    el.getAnimations()
      .find((x) => (x as CSSAnimation).animationName === "mood-spread")
      ?.finish();
  });
}

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("home opens on two letters, with no video and nothing pre-selected", async ({ page }) => {
  await openHome(page);
  await expect(page.getByRole("heading", { level: 2, name: "Choose a letter" })).toBeVisible();
  await expect(page.getByTestId("home")).toHaveAttribute("data-phase", "choose");
  await expect(page.getByTestId("card-dread")).toBeVisible();
  await expect(page.getByTestId("backdrop-video")).toHaveCount(0);
  await expect(page.getByTestId("home-reveal")).toHaveAttribute("data-on", "false");
  await expect(wash(page)).toHaveCount(0);
  expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
});

for (const [mood, title, whisper] of [
  ["wish", "A wish, sealed with love", "Every letter ends with the words you meant."],
  ["dread", "Some letters should stay sealed", "Don’t open it alone."],
] as const) {
  test(`${mood}: the wash grows from the picked letter, then the page speaks in its voice`, async ({ page }) => {
    await openHome(page);
    const card = page.getByTestId(`card-${mood}`);
    const box = (await card.boundingBox())!;
    await card.click();
    await expect(page.getByTestId("home")).toHaveAttribute("data-mood", mood);
    await expect(wash(page)).toHaveAttribute("data-phase", "spreading");
    const ox = await wash(page).evaluate((el) => parseFloat(el.style.getPropertyValue("--ox")));
    const oy = await wash(page).evaluate((el) => parseFloat(el.style.getPropertyValue("--oy")));
    expect(Math.abs(ox - (box.x + box.width / 2))).toBeLessThan(20);
    expect(Math.abs(oy - (box.y + box.height / 2))).toBeLessThan(20);
    await finishSpread(page);
    await expect(page.getByTestId("home")).toHaveAttribute("data-phase", "chosen");
    await expect(page.getByTestId("home-title")).toHaveText(title);
    await expect(page.getByTestId("home-title")).toBeFocused();
    await expect(page.getByTestId("home-whisper")).toHaveText(whisper);
    await expect(page.getByTestId("mood-announce")).not.toBeEmpty();
    await expect(page.getByTestId("home-create")).toHaveAttribute("href", "/create");
    await expect(page.getByTestId("home-choose")).toHaveAttribute("inert", "");
  });
}

test("Choose again returns to the letters and focuses the question", async ({ page }) => {
  await openHome(page);
  await page.getByTestId("card-dread").click();
  await finishSpread(page);
  await page.getByTestId("home-reset").click();
  await expect(page.getByTestId("home")).toHaveAttribute("data-phase", "choose");
  await expect(page.getByRole("heading", { level: 2, name: "Choose a letter" })).toBeFocused();
  await expect(page.getByTestId("home-reveal")).toHaveAttribute("data-on", "false");
  await page.getByTestId("card-wish").click();
  await expect(page.getByTestId("home")).toHaveAttribute("data-mood", "wish");
});

test("keyboard: Tab reaches Wish then Dread, Enter picks, focus lands on the reveal", async ({ page }) => {
  await openHome(page);
  // Past the skip link and the logo, the first stop in the scene is Wish.
  for (let i = 0; i < 6 && !(await page.getByTestId("card-wish").evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(page.getByTestId("card-wish")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("card-dread")).toBeFocused();
  await page.keyboard.press("Enter");
  await finishSpread(page);
  await expect(page.getByTestId("home-title")).toBeFocused();
  await expect(page.getByTestId("home-title")).toHaveText("Some letters should stay sealed");
});

test("home-create opens the composer", async ({ page }) => {
  await openHome(page);
  await page.getByTestId("card-wish").click();
  await finishSpread(page);
  await page.getByTestId("home-create").click();
  await expect(page).toHaveURL(/\/create$/);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("the new look shows at once, with no wash", async ({ page }) => {
    await openHome(page);
    await page.getByTestId("card-dread").click();
    await expect(page.getByTestId("home")).toHaveAttribute("data-phase", "chosen");
    await expect(wash(page)).not.toHaveAttribute("data-phase", "spreading");
    await expect(page.getByTestId("home-title")).toHaveText("Some letters should stay sealed");
    const running = await page.evaluate(() =>
      document
        .getAnimations()
        .map((a) => (a as CSSAnimation).animationName)
        .filter((n) => n?.startsWith("home-")),
    );
    expect(running).toEqual([]);
  });
});

test.describe("360 px", () => {
  test.use({ viewport: { width: 360, height: 740 } });
  for (const mood of ["wish", "dread"] as const) {
    test(`${mood}: no side scroll and no axe violations before and after the pick`, async ({ page }) => {
      await openHome(page);
      expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
      const before = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
      expect(before.violations).toEqual([]);
      await page.getByTestId(`card-${mood}`).click();
      await finishSpread(page);
      await expect(page.getByTestId("home-title")).toBeVisible();
      expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
      const after = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
      expect(after.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }
});
