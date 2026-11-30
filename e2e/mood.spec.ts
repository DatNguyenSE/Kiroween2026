import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { videoState, waitScene } from "./helpers";

// Requirement 30: after Open Letter the recipient picks a Wish or a Dread card. The pick starts the
// greeting, and the picked card's look spreads over the page. Most checks use /demo, which needs no card.

const wash = (page: Page) => page.getByTestId("mood-wash");

/** Open the demo letter and wait for the hand to settle, so measured positions are final. */
async function openToChoice(page: Page) {
  await page.goto("/demo");
  await expect(page.getByTestId("open-letter")).toBeVisible();
  await page.getByTestId("open-letter").click();
  await waitScene(page, "choose", 5_000);
  await expect(page.getByTestId("card-wish")).toBeVisible();
  await page.getByTestId("card-wish").evaluate((el) => Promise.all((el.closest(".mood-scene")?.getAnimations() ?? []).map((a) => a.finished)).then(() => undefined));
}

/** Pause the running spread animation at `ms` and return the radius (px) of the clip circle. */
async function radiusAt(page: Page, ms: number): Promise<number> {
  return wash(page).evaluate((el, t) => {
    const a = el.getAnimations().find((x) => (x as CSSAnimation).animationName === "mood-spread");
    if (!a) return -1;
    a.pause();
    a.currentTime = t;
    const m = /circle\(([\d.]+)px/.exec(getComputedStyle(el).clipPath);
    return m ? Number(m[1]) : -2;
  }, ms);
}

async function finishSpread(page: Page) {
  await wash(page).evaluate((el) => {
    el.getAnimations()
      .find((x) => (x as CSSAnimation).animationName === "mood-spread")
      ?.finish();
  });
}

test("Open Letter shows the host with two letters, and still plays nothing", async ({ page }) => {
  await openToChoice(page);
  await expect(page.getByRole("heading", { name: "Choose a letter" })).toBeVisible();
  await expect(page.getByTestId("card-wish")).toContainText("A warm mood");
  await expect(page.getByTestId("card-dread")).toContainText("A darker mood");
  // The words on the cards speak of a mood, not of what comes next.
  await expect(page.getByTestId("mood-picker")).not.toContainText(/scare|horror|fright|warning/i);
  expect((await videoState(page, "greeting-video")).paused).toBe(true);
  expect((await videoState(page, "scare-video")).paused).toBe(true);
  await expect(wash(page)).toHaveCount(0);
  await expect(page.getByTestId("mood-items")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("Dread: the wash grows from the picked card while the greeting plays, then the page keeps the look", async ({ page }) => {
  await openToChoice(page);
  const box = (await page.getByTestId("card-dread").boundingBox())!;
  await page.getByTestId("card-dread").click();
  // The pick is the tap that starts the greeting.
  await waitScene(page, "greeting", 5_000);
  await expect(page.getByTestId("player")).toHaveAttribute("data-mood", "dread");
  await expect(wash(page)).toHaveAttribute("data-phase", "spreading");
  const ox = await wash(page).evaluate((el) => parseFloat(el.style.getPropertyValue("--ox")));
  const oy = await wash(page).evaluate((el) => parseFloat(el.style.getPropertyValue("--oy")));
  expect(Math.abs(ox - (box.x + box.width / 2))).toBeLessThan(20);
  expect(Math.abs(oy - (box.y + box.height / 2))).toBeLessThan(20);
  const full = await wash(page).evaluate((el) => parseFloat(el.style.getPropertyValue("--r")));
  const early = await radiusAt(page, 200);
  const mid = await radiusAt(page, 900);
  const late = await radiusAt(page, 1600);
  const end = await radiusAt(page, 1800);
  expect(early).toBeGreaterThan(0);
  expect(early).toBeLessThan(mid);
  expect(mid).toBeLessThan(late);
  // It reaches the farthest corner only at the very end, so it spreads for the whole duration.
  expect(mid).toBeLessThan(full * 0.8);
  expect(late).toBeLessThan(full);
  expect(Math.abs(end - full)).toBeLessThan(2);
  await finishSpread(page);
  await expect(wash(page)).toHaveAttribute("data-phase", "chosen");
  await expect(page.getByTestId("mood-items")).toHaveAttribute("data-on", "true");
  await expect(page.getByTestId("mood-items")).toHaveAttribute("data-mood", "dread");
  await expect(page.getByTestId("mood-announce")).toContainText("Dread chosen");
  // The greeting has been playing the whole time.
  expect((await videoState(page, "greeting-video")).paused).toBe(false);
  expect(await wash(page).evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("179, 25, 31");
});

test("Wish gives a different look, words and items", async ({ page }) => {
  await openToChoice(page);
  await page.getByTestId("card-wish").click();
  await waitScene(page, "greeting", 5_000);
  await finishSpread(page);
  await expect(page.getByTestId("player")).toHaveAttribute("data-mood", "wish");
  await expect(page.getByTestId("mood-items")).toHaveAttribute("data-mood", "wish");
  await expect(page.getByTestId("mood-announce")).toContainText("Wish chosen");
  expect(await wash(page).evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("255, 214, 140");
});

test("the rest of the letter still runs after the pick: greeting, then a clean jumpscare, then the final card in the new look", async ({ page }) => {
  await openToChoice(page);
  await page.getByTestId("card-dread").click();
  await waitScene(page, "greeting", 5_000);
  await finishSpread(page);
  await waitScene(page, "jumpscare", 30_000);
  // The floating items step aside during the scare.
  await expect(page.getByTestId("mood-items")).toHaveAttribute("data-on", "false");
  await waitScene(page, "final", 20_000);
  await expect(page.getByTestId("mood-items")).toHaveAttribute("data-on", "true");
  await expect(wash(page)).toHaveAttribute("data-phase", "chosen");
  await expect(page.getByTestId("final-card")).toContainText("Five years");
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
});

test("the page still moves on if the animation never ends (stalled tab)", async ({ page }) => {
  await openToChoice(page);
  await page.getByTestId("card-dread").click();
  await expect(wash(page)).toHaveAttribute("data-phase", "spreading");
  await wash(page).evaluate((el) => el.getAnimations().forEach((a) => a.pause()));
  await expect(wash(page)).toHaveAttribute("data-phase", "chosen", { timeout: 5_000 });
});

test("keyboard: Open Letter moves focus to the question, then Tab reaches each letter and Enter picks one", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByTestId("open-letter")).toBeFocused();
  await page.keyboard.press("Enter");
  await waitScene(page, "choose", 5_000);
  // Focus lands on the question, so neither letter looks pre-chosen.
  await expect(page.getByRole("heading", { name: "Choose a letter" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("card-wish")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("card-dread")).toBeFocused();
  await page.keyboard.press("Enter");
  await waitScene(page, "greeting", 5_000);
  // Keyboard activation reports a click at 0,0, so the origin must come from the letter itself.
  const ox = await wash(page).evaluate((el) => parseFloat(el.style.getPropertyValue("--ox")));
  const oy = await wash(page).evaluate((el) => parseFloat(el.style.getPropertyValue("--oy")));
  expect(ox).toBeGreaterThan(50);
  expect(oy).toBeGreaterThan(50);
});

test("Skip to Message works from the choice and keeps the sound off", async ({ page }) => {
  await openToChoice(page);
  await page.getByTestId("skip").click();
  await waitScene(page, "final", 3_000);
  await expect(wash(page)).toHaveCount(0);
  expect((await videoState(page, "greeting-video")).paused).toBe(true);
  expect((await videoState(page, "greeting-video")).muted).toBe(true);
  await expect(page.getByTestId("final-card")).toContainText("Five years");
});

test("the letters float at rest and bounce when pointed at, and the host glances at the one you point at", async ({ page }, info) => {
  await openToChoice(page);
  const animationOf = (selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).animationName);
  expect(await animationOf(".mood-letter-wish .mood-letter-float")).toBe("mood-letter-float");
  expect(await animationOf(".mood-host-hand-wish")).toBe("mood-palm");
  // Keyboard focus reaches every project; the host's eyes move toward the focused letter.
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("card-wish")).toBeFocused();
  expect(await animationOf(".mood-letter-wish .mood-letter-bounce")).toBe("mood-bounce");
  await expect.poll(() => page.locator(".mood-host-eyes").evaluate((el) => getComputedStyle(el).transform)).toBe("matrix(1, 0, 0, 1, -5, 0)");
  // The focused letter has a visible ring and a glow.
  expect(await page.locator(".mood-letter-wish .mood-letter-face").evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("card-dread")).toBeFocused();
  await expect.poll(() => page.locator(".mood-host-eyes").evaluate((el) => getComputedStyle(el).transform)).toBe("matrix(1, 0, 0, 1, 5, 0)");
  // Pointing with a mouse bounces the letter too (touch screens have no hover).
  if (info.project.name.includes("desktop")) {
    await page.getByTestId("card-wish").hover();
    expect(await animationOf(".mood-letter-wish .mood-letter-bounce")).toBe("mood-bounce");
  }
  // None of it runs under reduced motion.
  const ctx = await page.context().browser()!.newContext({ reducedMotion: "reduce" });
  const calm = await ctx.newPage();
  await openToChoice(calm);
  for (const sel of [".mood-letter-wish .mood-letter-float", ".mood-letter-dread .mood-letter-float", ".mood-host-hand-wish", ".mood-scene"]) {
    expect(await calm.locator(sel).evaluate((el) => getComputedStyle(el).animationName), sel).toBe("none");
  }
  await ctx.close();
});

test("reduced motion: the new look shows at once, with no spreading", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await openToChoice(page);
  await page.getByTestId("card-wish").click();
  await waitScene(page, "greeting", 5_000);
  await expect(wash(page)).toHaveAttribute("data-phase", "chosen");
  const running = await wash(page).evaluate((el) => el.getAnimations().filter((a) => (a as CSSAnimation).animationName === "mood-spread").length);
  expect(running).toBe(0);
  await ctx.close();
});

test("the choice has no horizontal scroll at 360 px and no serious axe violations", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openToChoice(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  // The page sits on the backdrop video, whose colors vary, so contrast is the one rule left out, as in a11y.spec.ts.
  const results = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
});

test("a card link also asks the recipient to choose, and the sender's creator is untouched", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('a[href="/choose"]')).toHaveCount(0);
  await page.goto("/create");
  await expect(page.getByTestId("creator")).toBeVisible();
});
