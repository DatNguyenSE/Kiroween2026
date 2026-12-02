import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fillBasics, openCard, passDread, publish, readAfterScare, retryAfterScare, summonDemon } from "./helpers";

// Req 22, 8.6, 8.10: narrow screens, keyboard only, reduced motion, axe scan.
test("no horizontal scroll at 360 px and no serious axe violations", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const url of ["/", "/create", "/create?mood=dread", "/demo"]) {
    await page.goto(url);
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, url).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes[0]?.target}`), url).toEqual([]);
  }
});

test("a Dread card works with the keyboard only: Open the box, sound, the spirit board, Try again, Read the letter", async ({ page }) => {
  test.setTimeout(150_000);
  await fillBasics(page, { recipient: "Kai", occasion: "halloween", spiritWord: "owl" });
  const link = await publish(page);
  await page.goto(link);
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  // The locked key modal: Enter on the focused "Summon the demon".
  await summonDemon(page, { keyboard: true });
  // Mute is keyboard reachable on the board; Dread has no Skip.
  const toggle = page.getByTestId("sound-toggle");
  await toggle.focus();
  const before = await toggle.getAttribute("aria-pressed");
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
  await expect(page.getByTestId("skip")).toHaveCount(0);
  // Tab to the hidden letter input, spell OWL, then a wrong key; the message's only button takes focus.
  await passDread(page, { word: "OWL", answer: "wrong-key", keyboard: true });
  await retryAfterScare(page, { keyboard: true });
  // OWL on the board again, then OWL in the focused key input and Enter.
  await passDread(page, { word: "OWL", answer: "right", keyboard: true });
  await readAfterScare(page, { keyboard: true });
  await page.getByTestId("prank-cta").focus();
  await expect(page.getByTestId("prank-cta")).toBeFocused();
});

test("the judges' letter works with the keyboard only: Open the box, spell KIRO, Read the letter (44.4)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/demo");
  await expect(page.getByTestId("box-card")).toContainText("For the Kiroween judges", { timeout: 60_000 });
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  await passDread(page, { word: "KIRO", answer: "right", keyboard: true });
  await readAfterScare(page, { keyboard: true });
  await expect(page.getByTestId("final-card")).toContainText("Thank you for opening this letter");
  await expect(page.getByTestId("final-card")).toContainText("With love, the Wish & Dread team");
  await page.getByTestId("prank-cta").focus();
  await expect(page.getByTestId("prank-cta")).toBeFocused();
});

test("reduced motion: no drip animation, a still board and opacity-only scare, and the judges' letter still plays through", async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/demo");
  await openCard(page);
  // Drips animate only inside a Dread stage (`.mood-dread`); probe the stylesheet with a drip inside one.
  const anim = await page
    .getByTestId("player")
    .first()
    .evaluate((player) => {
      const probe = document.createElement("div");
      probe.className = "stage mood-dread";
      probe.setAttribute("aria-hidden", "true");
      probe.innerHTML = '<div class="drips"><span class="drip"></span></div>';
      player.appendChild(probe);
      const name = getComputedStyle(probe.querySelector(".drip")!).animationName;
      probe.remove();
      return name;
    });
  expect(anim).toBe("none");
  await expect(page.getByTestId("carton")).toHaveClass(/\bis-reduced\b/);
  await summonDemon(page);
  await expect(page.getByTestId("spirit-board")).toHaveClass(/\bspirit-reduced\b/);
  await passDread(page, { word: "KIRO", answer: "wrong-key" });
  await expect(page.getByTestId("impact-overlay")).toHaveClass(/\bimpact-reduced\b/, { timeout: 25_000 });
  await retryAfterScare(page);
  await passDread(page, { word: "KIRO", answer: "right" });
  await readAfterScare(page);
  await expect(page.getByTestId("final-card")).toContainText("With love, the Wish & Dread team");
  await ctx.close();
});
