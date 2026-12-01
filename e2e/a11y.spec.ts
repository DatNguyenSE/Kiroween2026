import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fillBasics, openLetter, passRitual, publish, waitScene, waitVideoPlaying } from "./helpers";

// Req 22, 8.6, 8.10, 41.13: narrow screens, keyboard only, reduced motion, axe scan.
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

test("the recipient flow works with the keyboard only, ritual included", async ({ page }) => {
  await fillBasics(page, { recipient: "Kai", occasion: "congrats" });
  const link = await publish(page);
  await page.goto(link);
  await expect(page.getByTestId("open-letter")).toBeFocused();
  await page.keyboard.press("Enter");
  await waitScene(page, "greeting", 5_000);
  // Let the autoplay outcome settle (sound on, or the muted fallback) before toggling.
  await waitVideoPlaying(page, "greeting-video");
  const toggle = page.getByTestId("sound-toggle");
  await toggle.focus();
  const before = await toggle.getAttribute("aria-pressed");
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("skip")).toBeFocused();
  // When the greeting ends, the ritual control takes focus. Enter pulls the popper, and after the
  // fake-out "Pull it again" takes focus and Enter starts the jumpscare (41.13, 22.2).
  await passRitual(page, { mood: "dread", keyboard: true, timeout: 30_000 });
  await waitScene(page, "jumpscare", 10_000);
  await waitScene(page, "final", 20_000);
  await page.getByTestId("prank-cta").focus();
  await expect(page.getByTestId("prank-cta")).toBeFocused();
});

test("reduced motion removes the drip animation", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/demo");
  await openLetter(page);
  await waitScene(page, /^(greeting|card)$/, 10_000);
  // Drips animate only inside a Dread stage (`.mood-dread`). With the ritual, the greeting ends the same in
  // both moods, so probe the stylesheet with a drip inside a Dread stage instead of waiting for the scare.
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
  await ctx.close();
});
