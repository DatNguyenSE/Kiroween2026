/**
 * Capture evidence screenshots of the main screens.
 *   npx tsx scripts/screenshots.ts [baseUrl]
 * Writes PNGs to docs/evidence/screens/. Requires the app running.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, webkit, type Browser, type Page } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3000";
const out = path.join(process.cwd(), "docs", "evidence", "screens");

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: false });
  console.log("saved", name);
}

async function flow(browser: Browser, tag: string, viewport: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`${base}/`);
  await shoot(page, `${tag}-home`);
  await page.goto(`${base}/create`);
  await page.getByTestId("occasion-anniversary").check({ force: true });
  await page.getByTestId("recipient-name").fill("Jordan");
  await page.getByTestId("sender-name").fill("Riley");
  await page.waitForTimeout(800);
  await shoot(page, `${tag}-create-top`);
  await page.getByTestId("editor-stage").scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await shoot(page, `${tag}-create-style`);
  await page.getByTestId("publish").click();
  await page.getByTestId("share-panel").waitFor();
  await shoot(page, `${tag}-share`);
  const link = await page.getByTestId("card-link").inputValue();
  const r = await (await browser.newContext({ viewport })).newPage();
  await r.goto(link);
  await r.getByTestId("sealed-letter").waitFor();
  await shoot(r, `${tag}-sealed`);
  await r.getByTestId("open-letter").click();
  await r.getByTestId("card-wish").click();
  await r.waitForTimeout(2500);
  await shoot(r, `${tag}-greeting`);
  await r.waitForFunction(() => document.querySelector("[data-testid=player]")?.getAttribute("data-scene") === "jumpscare", null, { timeout: 20000 });
  await r.waitForTimeout(1200);
  await shoot(r, `${tag}-jumpscare`);
  await r.getByTestId("final").waitFor({ timeout: 20000 });
  await r.waitForTimeout(1300);
  await shoot(r, `${tag}-final`);
  await ctx.close();
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const c = await chromium.launch();
  await flow(c, "chromium-mobile", { width: 390, height: 844 });
  await flow(c, "chromium-desktop", { width: 1280, height: 800 });
  await c.close();
  if (process.argv.includes("--webkit")) {
    const w = await webkit.launch();
    await flow(w, "webkit-mobile", { width: 390, height: 844 });
    await w.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
