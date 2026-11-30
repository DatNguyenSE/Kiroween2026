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
  const b = (await page.getByTestId("spider").boundingBox())!;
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
  await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "idle", { timeout: 3_000 });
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
  await expect(page.getByTestId("create-dread")).toBeFocused();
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
  await page.getByTestId("spider").click();
  await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "fade");
  await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "dread", { timeout: 4_000 });
  expect(new URL(page.url()).pathname).toBe("/");
  await ctx.close();
});
