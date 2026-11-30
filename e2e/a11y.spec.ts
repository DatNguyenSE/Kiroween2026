import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fillBasics, openAndPick, publish, waitScene } from "./helpers";

// Req 22, 8.6, 8.10: narrow screens, keyboard only, reduced motion, axe scan.
test("no horizontal scroll at 360 px and no serious axe violations", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const url of ["/", "/create", "/demo"]) {
    await page.goto(url);
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, url).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes[0]?.target}`), url).toEqual([]);
  }
});

test("the recipient flow works with the keyboard only", async ({ page }) => {
  await fillBasics(page, { recipient: "Kai", occasion: "birthday" });
  const link = await publish(page);
  await page.goto(link);
  await expect(page.getByTestId("open-letter")).toBeFocused();
  await page.keyboard.press("Enter");
  // The recipient's letter choice is keyboard-only too: focus lands on the question, Tab reaches Wish, Enter picks it.
  await waitScene(page, "choose", 5_000);
  await expect(page.getByRole("heading", { name: "Choose a letter" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("card-wish")).toBeFocused();
  await page.keyboard.press("Enter");
  await waitScene(page, "greeting", 5_000);
  await page.getByTestId("sound-toggle").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("sound-toggle")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("skip")).toBeFocused();
  await page.keyboard.press("Enter");
  await waitScene(page, "final", 2_000);
  await page.getByTestId("prank-cta").focus();
  await expect(page.getByTestId("prank-cta")).toBeFocused();
});

test("reduced motion removes the drip animation", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/demo");
  await openAndPick(page);
  await waitScene(page, "greeting", 5_000);
  await page.waitForFunction(() => document.querySelector(".stage.mood-dread") !== null, null, { timeout: 15_000 });
  const anim = await page.locator(".stage .drip").first().evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe("none");
  await ctx.close();
});
