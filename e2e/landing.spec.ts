import { expect, test, type Page } from "@playwright/test";

// Requirement 30: the ordinary home page, the spider, and the Unmasking.

async function ready(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "idle");
  // Pointer handlers attach on hydration.
  await page.waitForFunction(() => !!document.querySelector('[data-testid="spider"]') && document.readyState === "complete");
  await page.waitForTimeout(300);
}

async function pull(page: Page, dy: number) {
  const spider = page.getByTestId("spider");
  const b = (await spider.boundingBox())!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 10, y + dy, { steps: 20 });
  await page.mouse.up();
}

test("home looks like a plain card maker and plays nothing (30.1)", async ({ page }) => {
  await ready(page);
  await expect(page.getByText("Wish", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("psst… don't pull the spider")).toBeVisible();
  await expect(page.getByTestId("create-wish")).toBeVisible();
  await expect(page.locator("video")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pull the spider" })).toBeVisible();
});

test("a short pull springs back and stays on the page (30.4)", async ({ page }) => {
  await ready(page);
  await pull(page, 80);
  await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "idle", { timeout: 6_000 });
  await page.waitForTimeout(500);
  expect(new URL(page.url()).pathname).toBe("/");
});

test("a full pull unmasks the page, stays on it, and the Dread button opens the creator (30.5, 30.10, 30.13)", async ({ page }) => {
  await ready(page);
  const t0 = Date.now();
  await pull(page, 240);
  await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "unmask");
  await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "dread", { timeout: 8_000 });
  // The choreography is timed to 2.8 s; allow slack for slow CI machines.
  expect(Date.now() - t0).toBeLessThan(6_000);
  // Nothing navigates on its own.
  await page.waitForTimeout(800);
  expect(new URL(page.url()).pathname).toBe("/");
  const cta = page.getByTestId("create-dread");
  await expect(cta).toHaveText("Plan the scare");
  // A pointer start leaves focus alone, so no focus ring appears for mouse and touch users.
  await expect(cta).not.toBeFocused();
  // The Wish scene underneath is out of reach for pointer, keyboard and screen readers.
  await expect(page.locator(".lp-wish")).toHaveAttribute("inert", "");
  await cta.click();
  await page.waitForURL(/\/create\?mood=dread$/);
  await expect(page.getByTestId("creator")).toHaveAttribute("data-mood", "dread", { timeout: 30_000 });
});

test("Enter on the spider does the same as a pull (30.6)", async ({ page }) => {
  await ready(page);
  await page.getByTestId("spider").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "dread", { timeout: 8_000 });
  // Check the element itself: headless WebKit sometimes reports the window as inactive to toBeFocused().
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-testid"))).toBe("create-dread");
  await page.keyboard.press("Enter");
  await page.waitForURL(/mood=dread/);
});

test("Create a card opens the Wish creator with no unmasking (30.7, 31.2)", async ({ page }) => {
  await ready(page);
  await page.getByTestId("create-wish").click();
  await page.waitForURL(/\/create$/);
  await expect(page.getByTestId("creator")).toHaveAttribute("data-mood", "wish", { timeout: 30_000 });
});

test("reduced motion: no sway, a plain crossfade (30.9)", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await ready(page);
  const sway = await page.locator(".lp-sway").evaluate((el) => getComputedStyle(el).animationName);
  expect(sway).toBe("none");
  // Record every phase from inside the page: on a busy run the short fade can end before the next poll.
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="landing"]')!;
    const w = window as unknown as { __phases: string[] };
    w.__phases = [el.getAttribute("data-phase") ?? ""];
    new MutationObserver(() => w.__phases.push(el.getAttribute("data-phase") ?? "")).observe(el, { attributes: true, attributeFilter: ["data-phase"] });
  });
  await page.getByTestId("spider").click();
  await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "dread", { timeout: 8_000 });
  const phases = await page.evaluate(() => (window as unknown as { __phases: string[] }).__phases);
  // A plain crossfade: through "fade", never the animated "unmask" wash.
  expect(phases).toContain("fade");
  expect(phases).not.toContain("unmask");
  expect(new URL(page.url()).pathname).toBe("/");
  await ctx.close();
});

test("examples: Christmas wide first, then Halloween and Congrats, each with a Dread twin; four chips (40.1, 40.3, 40.4)", async ({ page }) => {
  await ready(page);
  const banners = page.locator('[data-testid^="banner-"]');
  await expect(banners).toHaveCount(3);
  expect(await banners.evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")))).toEqual([
    "banner-christmas",
    "banner-halloween",
    "banner-congrats",
  ]);
  const xmas = (await page.getByTestId("banner-christmas").boundingBox())!;
  const hall = (await page.getByTestId("banner-halloween").boundingBox())!;
  // Desktop: one wide banner over a row of two. Phones stack all three at full width.
  if (page.viewportSize()!.width > 820) expect(xmas.width).toBeGreaterThan(hall.width * 1.5);
  else expect(Math.abs(xmas.width - hall.width)).toBeLessThan(2);
  // Each Wish photo has a Dread twin in the same place, so the nightfall turns one into the other.
  for (const o of ["christmas", "halloween", "congrats"]) {
    const srcs = await page.locator(`[data-key="b-${o}"] .lp-banner-img`).evaluateAll((els) => els.map((e) => e.getAttribute("src")));
    expect(srcs).toEqual([`/photo/landing/ex-${o}-wish.webp`, `/photo/landing/ex-${o}-dread.webp`]);
  }
  for (const id of ["christmas", "halloween", "congrats", "custom"]) await expect(page.getByTestId(`chip-${id}`)).toBeVisible();
  // Nothing scrolls sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
