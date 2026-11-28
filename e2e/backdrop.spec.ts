import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { fillBasics, publish } from "./helpers";

/**
 * Cinematic backdrop (Requirement 29): the gate on `/`, the held frame on `/create` and
 * `/demo`, the outro after publishing, Skip, failure and reduced motion.
 * WebKit on Windows captures black video frames, so every check reads the video's state
 * (paused, currentTime, muted) instead of its pixels.
 */
const INTRO_END = 2.15;
const SCREENS = path.join(process.cwd(), "docs", "evidence", "screens");

async function hydrated(page: Page) {
  await expect(page.locator("html")).toHaveAttribute("data-backdrop-phase", /.+/, { timeout: 60_000 });
}

async function video(page: Page) {
  return page.getByTestId("backdrop-video").evaluate((v: HTMLVideoElement) => ({ paused: v.paused, muted: v.muted, time: v.currentTime, ended: v.ended, duration: v.duration }));
}

/** Evidence screenshots for docs/TEST_REPORT.md, from one project only to keep the repo small. */
async function shot(page: Page, info: TestInfo, name: string) {
  if (info.project.name !== "chromium-desktop") return;
  fs.mkdirSync(SCREENS, { recursive: true });
  await page.screenshot({ path: path.join(SCREENS, `backdrop-${info.project.name}-${name}.png`) });
}

async function heldReady(page: Page) {
  await expect(page.getByTestId("backdrop")).toHaveAttribute("data-phase", "held");
  await expect(page.getByTestId("backdrop-video")).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
}

test.describe("landing gate", () => {
  test("starts on frame 0 with an Explore gate and plays nothing before it (29.1)", async ({ page }, info) => {
    await page.goto("/");
    await hydrated(page);
    await expect(page.getByTestId("intro-stage")).toBeVisible();
    await expect(page.getByTestId("explore")).toBeVisible();
    await expect(page.getByTestId("explore")).toHaveText("Explore");
    await expect(page.getByTestId("landing-content")).toBeHidden();
    await expect(page.getByTestId("backdrop")).toHaveAttribute("data-phase", "intro");
    await page.waitForTimeout(1500);
    const v = await video(page);
    expect(v.paused).toBe(true);
    expect(v.time).toBeLessThan(0.1);
    await shot(page, info, "1-intro");
  });

  test("Explore plays to 2.15 s with sound, pauses, then shows the content (29.2, 29.10)", async ({ page }, info) => {
    await page.goto("/");
    await hydrated(page);
    await page.getByTestId("explore").click();
    await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "held", { timeout: 20_000 });
    await expect(page.getByTestId("landing-content")).toBeVisible();
    await expect(page.getByRole("link", { name: "Create a card" }).last()).toBeVisible();
    await expect(page.getByRole("link", { name: "Open the judge demo" })).toBeVisible();
    await expect(page.getByTestId("intro-stage")).toBeHidden();
    await page.waitForTimeout(800); // a paused video must stay put
    const v = await video(page);
    expect(v.paused).toBe(true);
    expect(v.muted).toBe(false);
    expect(v.time).toBeGreaterThanOrEqual(INTRO_END - 0.01);
    expect(v.time).toBeLessThan(INTRO_END + 0.15);
    await shot(page, info, "2-landing");
  });

  test("the mute toggle silences the intro (29.10)", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    const mute = page.getByTestId("backdrop-mute");
    await expect(mute).toHaveAttribute("aria-pressed", "false");
    await mute.click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("explore").click();
    await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "held", { timeout: 20_000 });
    expect((await video(page)).muted).toBe(true);
  });

  test("a reload starts from the gate again", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await page.getByTestId("explore").click();
    await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "held", { timeout: 20_000 });
    await page.reload();
    await hydrated(page);
    await expect(page.getByTestId("explore")).toBeVisible();
    await expect(page.getByTestId("backdrop")).toHaveAttribute("data-phase", "intro");
  });
});

test.describe("held frame", () => {
  for (const route of ["/create", "/demo"]) {
    test(`${route} shows the held frame when opened directly (29.3)`, async ({ page }, info) => {
      await page.goto(route);
      await hydrated(page);
      await heldReady(page);
      const v = await video(page);
      expect(v.paused).toBe(true);
      expect(v.time).toBeGreaterThanOrEqual(INTRO_END - 0.01);
      expect(v.time).toBeLessThan(INTRO_END + 0.15);
      await shot(page, info, `3-${route.slice(1)}`);
    });
  }

  test("the same video persists across navigation and does not replay (29.3)", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await page.getByTestId("explore").click();
    await expect(page.getByTestId("landing")).toHaveAttribute("data-phase", "held", { timeout: 20_000 });
    await page.getByTestId("backdrop-video").evaluate((v: HTMLVideoElement) => (v.dataset.mark = "kept"));
    await page.getByRole("link", { name: "Create a card" }).last().click();
    await expect(page).toHaveURL(/\/create$/);
    await expect(page.getByTestId("backdrop-video")).toHaveAttribute("data-mark", "kept");
    await expect(page.getByTestId("backdrop")).toHaveAttribute("data-phase", "held");
    const v = await video(page);
    expect(v.paused).toBe(true);
    expect(v.time).toBeLessThan(INTRO_END + 0.15);
  });

  test("a card link has no backdrop (29.4)", async ({ page, browser }) => {
    await fillBasics(page, { recipient: "Mira" });
    const link = await publish(page);
    const ctx = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
    const r = await ctx.newPage();
    await r.goto(link);
    await expect(r.getByTestId("open-letter")).toBeVisible();
    await expect(r.getByTestId("backdrop")).toHaveCount(0);
    await expect(r.locator('video[src*="/backdrop/"]')).toHaveCount(0);
    await ctx.close();
  });
});

test.describe("publish outro", () => {
  test("plays the rest of the video, ends on the last frame, then shows the link (29.5, 29.8)", async ({ page }, info) => {
    await fillBasics(page, { recipient: "Ines" });
    await hydrated(page);
    await heldReady(page);
    await page.getByTestId("publish").click();
    await expect(page.getByTestId("outro-stage")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("creator")).toHaveCount(0);
    await shot(page, info, "4-outro");
    await expect(page.getByTestId("share-panel")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("backdrop")).toHaveAttribute("data-phase", "ended");
    const v = await video(page);
    expect(v.paused).toBe(true);
    expect(v.time).toBeGreaterThan(v.duration - 0.3);
    expect(await page.getByTestId("card-link").inputValue()).toContain("/c/");
    await shot(page, info, "5-share");
  });

  test("Skip shows the link at once (29.7)", async ({ page }) => {
    await fillBasics(page, { recipient: "Ines" });
    await hydrated(page);
    await heldReady(page);
    await page.getByTestId("publish").click();
    await expect(page.getByTestId("outro-skip")).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("outro-skip").click();
    await expect(page.getByTestId("share-panel")).toBeVisible();
    expect((await video(page)).paused).toBe(true);
  });

  test("a failed publish never plays the outro (29.6)", async ({ page }) => {
    await page.goto("/create");
    await hydrated(page);
    await expect(page.getByTestId("creator")).toHaveAttribute("data-hydrated", "true", { timeout: 60_000 });
    await heldReady(page);
    await page.getByTestId("publish").click();
    await expect(page.getByTestId("form-error")).toBeVisible();
    await expect(page.getByTestId("outro-stage")).toHaveCount(0);
    await expect(page.getByTestId("backdrop")).toHaveAttribute("data-phase", "held");
    expect((await video(page)).paused).toBe(true);
  });

  test("Make another card returns to the held frame (29.9)", async ({ page }) => {
    await fillBasics(page, { recipient: "Ines" });
    await hydrated(page);
    await heldReady(page);
    await publish(page);
    await page.getByRole("button", { name: "Make another card" }).click();
    await expect(page.getByTestId("backdrop")).toHaveAttribute("data-phase", "held");
    await expect(page.getByTestId("creator")).toBeVisible();
  });
});

test.describe("video failure", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Playwright cannot intercept WebKit media requests.");

  test("falls back to stills and never blocks the page or the link (29.7)", async ({ page }) => {
    await page.route("**/backdrop/intro.mp4", (route) => route.abort());
    await page.goto("/");
    await hydrated(page);
    await expect(page.getByTestId("backdrop")).toHaveAttribute("data-failed", "true", { timeout: 20_000 });
    await page.getByTestId("explore").click();
    await expect(page.getByTestId("landing-content")).toBeVisible();
    await fillBasics(page, { recipient: "Ines" });
    await page.getByTestId("publish").click();
    await expect(page.getByTestId("share-panel")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("outro-stage")).toHaveCount(0);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("shows the held frame and the content at once, with no gate and no outro (29.11)", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await expect(page.getByTestId("landing-content")).toBeVisible();
    await expect(page.getByTestId("intro-stage")).toBeHidden();
    await expect(page.getByTestId("backdrop")).toHaveAttribute("data-phase", "held");
    await heldReady(page);
    expect((await video(page)).paused).toBe(true);
    await fillBasics(page, { recipient: "Ines" });
    await page.getByTestId("publish").click();
    await expect(page.getByTestId("share-panel")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("outro-stage")).toHaveCount(0);
  });
});
