/**
 * Screenshot helper for visual review (the UI review agent and art tasks use it; it never edits files).
 *   npx tsx scripts/shot.ts <url> [--size=390x844] [--browser=chromium|webkit] [--reduced] [steps...]
 * Steps run in order:
 *   --wait=<ms>            wait
 *   --click=<testid>       click the element with that data-testid
 *   --press=<key>          press a key on the focused element (Enter, Space, Tab)
 *   --drag=<testid>:<dx>:<dy>  mouse drag from the element's center
 *   --until=<testid>       wait until the element is visible (up to 30 s)
 *   --scene=<name>         wait until the player's data-scene is <name> (up to 45 s)
 *   --shot=<name>          save .local-shots/review/<name>.png
 * The app must already be running (default http://localhost:3000).
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, webkit } from "@playwright/test";

async function main() {
  const args = process.argv.slice(2);
  const url = args.find((a) => !a.startsWith("--"));
  if (!url) throw new Error("Pass a URL, for example http://localhost:3000/dev/cards?occasion=christmas&mood=dread");
  const opt = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
  const [w, h] = (opt("size") ?? "390x844").split("x").map(Number);
  const out = path.join(process.cwd(), ".local-shots", "review");
  fs.mkdirSync(out, { recursive: true });
  const engine = opt("browser") === "webkit" ? webkit : chromium;
  const browser = await engine.launch();
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: args.includes("--reduced") ? "reduce" : "no-preference", hasTouch: w < 700 });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: "networkidle", timeout: 120_000 });
  for (const a of args) {
    const [k, ...rest] = a.replace(/^--/, "").split("=");
    const v = rest.join("=");
    if (k === "wait") await page.waitForTimeout(Number(v));
    else if (k === "click") await page.getByTestId(v).first().click({ timeout: 30_000 });
    else if (k === "press") await page.keyboard.press(v);
    else if (k === "until") await page.getByTestId(v).first().waitFor({ state: "visible", timeout: 30_000 });
    else if (k === "scene") await page.waitForFunction((s) => document.querySelector("[data-testid=player]")?.getAttribute("data-scene") === s, v, { timeout: 45_000 });
    else if (k === "drag") {
      const [id, dx, dy] = v.split(":");
      const box = (await page.getByTestId(id).first().boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + Number(dx), y + Number(dy), { steps: 12 });
      await page.mouse.up();
    } else if (k === "shot") {
      const file = path.join(out, `${v}.png`);
      await page.screenshot({ path: file });
      console.log("saved", path.relative(process.cwd(), file));
    }
  }
  await browser.close();
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
