/**
 * Fixed visual review tour for the ui-costume-reviewer agent and the team. It only reads the app and
 * writes screenshots; it never starts a server or edits app files.
 *   npm run review:tour
 *   npx tsx scripts/review-tour.ts [baseUrl=http://localhost:3000] [--webkit]
 *
 * Saves viewport PNGs at 390x844 and 1280x800 to
 *   .local-shots/review/tour/<viewport>/<nn>-<name>.png       (<viewport> gains "-webkit" with --webkit)
 * Tour, per viewport:
 *   landing Wish (top, occasions, examples); the spider held below the pull threshold; the Unmasking
 *   after a click on "Pull the spider"; landing Dread (top, occasions, examples);
 *   /create and /create?mood=dread (who, who typed, words, clips, style; nothing is published);
 *   /dev/cards?occasion=christmas|halloween|congrats&mood=wish|dread: envelope, greeting, ritual wait,
 *   then Wish reward, or Dread fake-out, second control, scare and dark letter (animated cards only),
 *   then the final card.
 * A failed step is logged and saved as <nn>-<name>-FAILED.png. The rest of that flow is skipped, except
 * the final card, which is then reached with Skip to Message. Step numbers are fixed, so the same name
 * has the same number in every viewport. Each viewport folder is cleared first and gets a summary.json
 * (status, error and horizontal overflow per step). Exit 0 when the tour ran, even with failed steps;
 * exit 1 when the app is unreachable or the browser cannot start.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, webkit, type Browser, type Page } from "@playwright/test";
import { RITUAL, SPIDER } from "../lib/config";

type Status = "saved" | "failed" | "skipped" | "n/a";
interface Entry {
  step: string;
  status: Status;
  file?: string;
  note?: string;
  /** Horizontal overflow of the page in CSS px when the shot was taken (0 is omitted). */
  overflowPx?: number;
}
/** A step returns this when it does not apply to the flow, for example the dark letter of a video card. */
const NOT_APPLICABLE = "n/a";
type StepResult = void | typeof NOT_APPLICABLE | { note: string };
interface Step {
  name: string;
  run: (page: Page, broken: boolean) => Promise<StepResult>;
  /** Run even after an earlier step of the same flow failed. */
  always?: boolean;
}
interface Viewport {
  w: number;
  h: number;
}

const VIEWPORTS: Viewport[] = [
  { w: 390, h: 844 },
  { w: 1280, h: 800 },
];
const OCCASIONS = ["christmas", "halloween", "congrats"] as const;
const MOODS = ["wish", "dread"] as const;
type Occasion = (typeof OCCASIONS)[number];
type Mood = (typeof MOODS)[number];
const HIDE_DEV_ID = "review-tour-hide-dev";
const ESC = String.fromCharCode(27);
const ANSI = new RegExp(`${ESC}\\[[0-9;]*m`, "g");

const firstLine = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(ANSI, "").split("\n")[0].trim();

/** Rethrow with a plain English cause in front of Playwright's message. */
async function within<T>(what: string, p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    throw new Error(`${what}: ${firstLine(e)}`);
  }
}

// ---------- Page helpers (the waits follow scripts/shot.ts and e2e/helpers.ts) ----------

/** Open a URL. If Next.js shows an error overlay (another agent mid-edit), wait 20 s and reload once. */
async function open(page: Page, url: string) {
  for (let attempt = 0; ; attempt++) {
    await page.goto(url, { waitUntil: "load", timeout: 120_000 });
    const overlay = await page.locator("[data-nextjs-dialog], [data-nextjs-dialog-overlay]").count();
    if (!overlay) break;
    if (attempt >= 1) throw new Error(`Next.js shows an error overlay on ${url}. Another agent may be mid-edit; rerun the tour in a minute`);
    console.log(`    ${url} shows a Next.js error overlay; waiting 20 s and reloading`);
    await page.waitForTimeout(20_000);
  }
  // Judges see no dev indicator, so hide it. FAILED shots show it again, with any error overlay.
  await page.evaluate((id) => {
    if (document.getElementById(id)) return;
    const s = document.createElement("style");
    s.id = id;
    s.textContent = "nextjs-portal { display: none !important; }";
    document.head.appendChild(s);
  }, HIDE_DEV_ID);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

const scene = (page: Page) => page.evaluate(() => document.querySelector("[data-testid=player]")?.getAttribute("data-scene") ?? null);

async function waitScene(page: Page, names: string[], timeout: number) {
  await page.waitForFunction((n) => n.includes(document.querySelector("[data-testid=player]")?.getAttribute("data-scene") ?? ""), names, { timeout });
}

/** The animated card's phase: rise, letter, scare, bleed, burn, dark. */
async function waitCardPhase(page: Page, phases: string[], timeout: number) {
  await page.waitForFunction(
    (p) => {
      const card = document.querySelector("[data-testid=player] [data-testid=animated-card]") ?? document.querySelector("[data-testid=player] .ac[data-phase]");
      return p.includes(card?.getAttribute("data-phase") ?? "");
    },
    phases,
    { timeout },
  );
}

async function waitVideoTime(page: Page, testId: string, seconds: number, timeout: number) {
  await page.waitForFunction(
    ({ id, s }) => {
      const v = document.querySelector<HTMLVideoElement>(`[data-testid="${id}"]`);
      return !!v && v.currentTime > s;
    },
    { id: testId, s: seconds },
    { timeout },
  );
}

async function scrollToSection(page: Page, id: string) {
  const found = await page.evaluate((i) => {
    const el = document.getElementById(i);
    if (!el) return false;
    el.scrollIntoView({ block: "start", behavior: "instant" });
    return true;
  }, id);
  if (!found) throw new Error(`no element with id "${id}" on the page`);
  await page.waitForTimeout(800);
}

async function overflow(page: Page): Promise<number> {
  try {
    return await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
  } catch {
    return 0;
  }
}

// ---------- The tour ----------

class Tour {
  n = 0;
  entries: Entry[] = [];
  constructor(
    readonly dir: string,
    readonly label: string,
  ) {}

  add(e: Entry) {
    this.entries.push(e);
    const tag = { saved: "saved  ", failed: "FAILED ", skipped: "skipped", "n/a": "n/a    " }[e.status];
    const extra = [e.note, e.overflowPx ? `horizontal overflow ${e.overflowPx}px` : ""].filter(Boolean).join("; ");
    console.log(`  ${tag} ${e.file ? path.basename(e.file) : e.step}${extra ? `  (${extra})` : ""}`);
  }

  async save(page: Page, name: string): Promise<string> {
    const file = path.join(this.dir, `${name}.png`);
    await page.screenshot({ path: file, timeout: 20_000 });
    return path.relative(process.cwd(), file);
  }

  /** Save whatever is on screen, with the dev overlay visible. Never throws. */
  async saveFailed(page: Page, name: string): Promise<string | undefined> {
    try {
      await page.evaluate((id) => document.getElementById(id)?.remove(), HIDE_DEV_ID).catch(() => undefined);
      return await this.save(page, name);
    } catch {
      return undefined;
    }
  }

  /** One flow in a fresh browser context, so every flow starts from a clean page (landing in Wish, empty Creator). */
  async flow(browser: Browser, vp: Viewport, steps: Step[]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, hasTouch: vp.w < 700, reducedMotion: "no-preference" });
    const page = await ctx.newPage();
    let broken = false;
    try {
      for (const s of steps) {
        const name = `${String(++this.n).padStart(2, "0")}-${s.name}`;
        if (broken && !s.always) {
          this.add({ step: name, status: "skipped", note: "an earlier step of this flow failed" });
          continue;
        }
        try {
          const r = await s.run(page, broken);
          if (r === NOT_APPLICABLE) {
            this.add({ step: name, status: "n/a", note: "does not apply to this card" });
            continue;
          }
          const file = await this.save(page, name);
          const px = await overflow(page);
          this.add({ step: name, status: "saved", file, note: r?.note, overflowPx: px || undefined });
        } catch (e) {
          broken = true;
          // A player back at "sealed" mid-flow usually means the dev server reloaded the page (another agent saved a file).
          const at = await scene(page).catch(() => null);
          const file = await this.saveFailed(page, `${name}-FAILED`);
          this.add({ step: name, status: "failed", file, note: `${firstLine(e)}${at ? ` [player scene: ${at}]` : ""}` });
        }
      }
    } finally {
      await ctx.close().catch(() => undefined);
    }
  }
}

function landingWishSteps(base: string): Step[] {
  return [
    {
      name: "landing-wish-top",
      run: async (page) => {
        await open(page, `${base}/`);
        await within("the landing page did not render in Wish", page.locator("[data-testid=landing][data-phase=idle]").waitFor({ timeout: 30_000 }));
        await page.waitForTimeout(1_200);
      },
    },
    { name: "landing-wish-occasions", always: true, run: (page) => scrollToSection(page, "occasions") },
    { name: "landing-wish-examples", always: true, run: (page) => scrollToSection(page, "examples") },
  ];
}

function landingDreadSteps(base: string): Step[] {
  const spider = (page: Page) => page.getByRole("button", { name: "Pull the spider" });
  return [
    {
      // Held below the threshold: the thread stretches and the page darkens (30.3).
      name: "spider-pull",
      run: async (page) => {
        await open(page, `${base}/`);
        await within("the landing page did not render in Wish", page.locator("[data-testid=landing][data-phase=idle]").waitFor({ timeout: 30_000 }));
        await page.waitForTimeout(600);
        const box = await spider(page).boundingBox({ timeout: 10_000 });
        if (!box) throw new Error("the spider has no box on screen");
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 12, y + Math.round(SPIDER.pullThresholdPx * 0.8), { steps: 14 });
        await page.waitForTimeout(250);
      },
    },
    {
      // Release (it springs back), then click the spider: the Unmasking, caught while the wash spreads.
      name: "spider-unmasking",
      always: true,
      run: async (page) => {
        await page.mouse.up().catch(() => undefined);
        if (!(await page.getByTestId("landing").count())) await open(page, `${base}/`);
        await within("the spider did not spring back", page.locator("[data-testid=landing][data-phase=idle]").waitFor({ timeout: 8_000 }));
        await page.waitForTimeout(400);
        // force: the spider sways without pause, so Playwright's "stable" check would never pass.
        await within("could not click the spider", spider(page).click({ force: true, timeout: 10_000 }));
        await page.waitForTimeout(SPIDER.freezeMs + SPIDER.fallMs + Math.round(SPIDER.washMs * 0.4));
      },
    },
    {
      name: "landing-dread-top",
      run: async (page) => {
        await within("the page never settled in Dread", page.locator("[data-testid=landing][data-phase=dread]").waitFor({ timeout: SPIDER.settleMs + 8_000 }));
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.waitForTimeout(900);
      },
    },
    { name: "landing-dread-occasions", run: (page) => scrollToSection(page, "occasions") },
    { name: "landing-dread-examples", run: (page) => scrollToSection(page, "examples") },
  ];
}

async function nextCreatorStep(page: Page, target: string) {
  await within("could not press Next", page.getByTestId("step-next").click({ timeout: 10_000 }));
  await within(`the Creator did not move to the ${target} step (a required field may be empty)`, page.locator(`[data-testid=creator][data-step=${target}]`).waitFor({ timeout: 10_000 }));
  await page.waitForTimeout(1_000);
}

function creatorSteps(base: string, mood: Mood): Step[] {
  const occasion: Occasion = mood === "wish" ? "christmas" : "halloween";
  const url = mood === "wish" ? `${base}/create` : `${base}/create?mood=dread`;
  const p = `create-${mood}`;
  return [
    {
      name: `${p}-who`,
      run: async (page) => {
        await open(page, url);
        // Typing before React hydrates would be wiped by hydration.
        await within("the Creator never hydrated", page.locator("[data-testid=creator][data-hydrated=true]").waitFor({ timeout: 60_000 }));
        await page.waitForTimeout(900);
      },
    },
    {
      // In Dread, the shot lands while the typing creatures are still falling (31.8).
      name: `${p}-who-typed`,
      run: async (page) => {
        await within(`could not pick the ${occasion} occasion`, page.getByTestId(`occasion-${occasion}`).check({ force: true, timeout: 10_000 }));
        const name = page.getByTestId("recipient-name");
        await within("could not type the recipient name", name.click({ timeout: 10_000 }));
        await name.fill("");
        await name.pressSequentially("Mia Rose", { delay: 70 });
        await page.waitForTimeout(150);
      },
    },
    { name: `${p}-words`, run: (page) => nextCreatorStep(page, "words") },
    { name: `${p}-clips`, run: (page) => nextCreatorStep(page, "clips") },
    { name: `${p}-style`, run: (page) => nextCreatorStep(page, "style") },
  ];
}

/** Perform the first ritual gesture: RITUAL.knocks presses for the knock, one for unwrap and popper. */
async function ritualGesture(page: Page) {
  const kind = await page.getByTestId("ritual").getAttribute("data-ritual", { timeout: 5_000 });
  const presses = kind === "knock" ? RITUAL.knocks : 1;
  for (let i = 0; i < presses; i++) {
    await within(`could not press the ritual control (press ${i + 1} of ${presses})`, page.getByTestId("ritual-action").click({ timeout: 10_000 }));
    if (i < presses - 1) await page.waitForTimeout(350);
  }
}

/** Reach the final card from wherever a broken flow stopped. */
async function skipToMessage(page: Page, url: string) {
  let s = await scene(page);
  if (s === "final") return;
  if (s === null) {
    await open(page, url);
    s = await scene(page);
  }
  if (s === "sealed") await within("could not press Open Letter", page.getByTestId("open-letter").click({ timeout: 10_000 }));
  if ((await scene(page)) === "error") await page.getByTestId("error-read").click({ timeout: 10_000 });
  else await within("Skip to Message is not on screen", page.getByTestId("skip").click({ timeout: 10_000 }));
}

function cardSteps(base: string, occasion: Occasion, mood: Mood): Step[] {
  const url = `${base}/dev/cards?occasion=${occasion}&mood=${mood}`;
  const p = `${occasion}-${mood}`;
  // Learned at Open Letter: "card" for an animated card, "video" for a clip pair.
  let kind: "card" | "video" = "video";
  const steps: Step[] = [
    {
      name: `${p}-envelope`,
      run: async (page) => {
        await open(page, url);
        await within("the sealed letter did not appear", page.getByTestId("sealed-letter").waitFor({ timeout: 30_000 }));
        await page.waitForTimeout(800);
      },
    },
    {
      name: `${p}-greeting`,
      run: async (page) => {
        await within("could not press Open Letter", page.getByTestId("open-letter").click({ timeout: 10_000 }));
        await within("the greeting never started after Open Letter", waitScene(page, ["greeting", "card"], 20_000));
        kind = (await scene(page)) === "card" ? "card" : "video";
        if (kind === "card") {
          await within("the animated letter never rose", waitCardPhase(page, ["letter"], 10_000));
          await page.waitForTimeout(900);
        } else {
          await within("the greeting clip never played", waitVideoTime(page, "greeting-video", 1.2, 20_000));
        }
      },
    },
    {
      name: `${p}-ritual-wait`,
      run: async (page) => {
        await within("the Player never reached the ritual", waitScene(page, ["ritual"], 45_000));
        await within("the ritual did not start at step wait", page.locator("[data-testid=ritual][data-step=wait]").waitFor({ timeout: 5_000 }));
        await page.waitForTimeout(800);
      },
    },
  ];
  if (mood === "wish") {
    steps.push({
      name: `${p}-reward`,
      run: async (page) => {
        await ritualGesture(page);
        await within("the ritual never showed the reward", page.locator("[data-testid=ritual][data-step=reward]").waitFor({ timeout: 5_000 }));
        await page.waitForTimeout(Math.round(RITUAL.rewardMs * 0.45));
      },
    });
  } else {
    steps.push(
      {
        name: `${p}-fakeout`,
        run: async (page) => {
          await ritualGesture(page);
          await within("the ritual never showed the fake-out", page.locator("[data-testid=ritual][data-step=dud]").waitFor({ timeout: 5_000 }));
          await page.waitForTimeout(Math.round(RITUAL.fakeoutMs * 0.6));
        },
      },
      {
        name: `${p}-again`,
        run: async (page) => {
          await within("the second control never appeared", page.getByTestId("ritual-again").waitFor({ timeout: RITUAL.fakeoutMs + 10_000 }));
          await page.waitForTimeout(700);
        },
      },
      {
        name: `${p}-scare`,
        run: async (page) => {
          await within("could not press the second control", page.getByTestId("ritual-again").click({ timeout: 10_000 }));
          if (kind === "card") {
            await within("the card scare never started", waitCardPhase(page, ["scare"], 5_000));
            await page.waitForTimeout(500);
          } else {
            await within("the scare clip never started", waitScene(page, ["jumpscare"], 10_000));
            await within("the scare clip never played", waitVideoTime(page, "scare-video", 0.5, 15_000));
          }
        },
      },
      {
        name: `${p}-dark-letter`,
        run: async (page) => {
          if (kind !== "card") return NOT_APPLICABLE;
          await within("the dark letter never appeared", waitCardPhase(page, ["dark"], 10_000));
          await page.waitForTimeout(600);
        },
      },
    );
  }
  steps.push({
    name: `${p}-final`,
    always: true,
    run: async (page, broken) => {
      if (broken) await skipToMessage(page, url);
      else await within("the Player never reached the final card", waitScene(page, ["final"], 30_000));
      await within("the final card did not appear", page.getByTestId("final-card").waitFor({ timeout: 10_000 }));
      await page.waitForTimeout(1_200);
      return broken ? { note: "reached with Skip to Message after an earlier failure" } : undefined;
    },
  });
  return steps;
}

async function reachable(url: string): Promise<boolean> {
  try {
    await fetch(url, { signal: AbortSignal.timeout(120_000) });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const base = (args.find((a) => !a.startsWith("--")) ?? "http://localhost:3000").replace(/\/+$/, "");
  const useWebkit = args.includes("--webkit");
  const engineName = useWebkit ? "webkit" : "chromium";

  if (!(await reachable(`${base}/`))) {
    console.error(`No app answers at ${base}. Start it (npm run dev) or pass its URL, then rerun the tour.`);
    process.exit(1);
  }

  const root = path.join(process.cwd(), ".local-shots", "review", "tour");
  const tours: Tour[] = [];
  const browser = await (useWebkit ? webkit : chromium).launch();
  try {
    for (const vp of VIEWPORTS) {
      const label = `${vp.w}x${vp.h}${useWebkit ? "-webkit" : ""}`;
      const dir = path.join(root, label);
      // Only this viewport's own output from the last run, so stale FAILED shots cannot mislead a review.
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      const tour = new Tour(dir, label);
      tours.push(tour);
      console.log(`\n${label} (${engineName}, ${base})`);
      await tour.flow(browser, vp, landingWishSteps(base));
      await tour.flow(browser, vp, landingDreadSteps(base));
      for (const mood of MOODS) await tour.flow(browser, vp, creatorSteps(base, mood));
      for (const occasion of OCCASIONS) for (const mood of MOODS) await tour.flow(browser, vp, cardSteps(base, occasion, mood));
      fs.writeFileSync(path.join(dir, "summary.json"), JSON.stringify({ baseUrl: base, browser: engineName, viewport: label, entries: tour.entries }, null, 2));
    }
  } finally {
    await browser.close();
  }

  console.log("\nSummary");
  for (const t of tours) {
    const count = (s: Status) => t.entries.filter((e) => e.status === s).length;
    console.log(`\n${t.label}: ${count("saved")} saved, ${count("failed")} failed, ${count("skipped")} skipped, ${count("n/a")} not applicable`);
    for (const e of t.entries) if (e.file) console.log(`  ${e.file.replaceAll("\\", "/")}`);
    for (const e of t.entries.filter((x) => x.status === "failed")) console.log(`  FAILED ${e.step}: ${e.note}`);
    for (const e of t.entries.filter((x) => x.overflowPx)) console.log(`  OVERFLOW ${e.step}: page is ${e.overflowPx}px wider than the viewport`);
  }
  console.log(`\nOpen the PNGs with the read tool. Per-step details: ${path.relative(process.cwd(), root).replaceAll("\\", "/")}/<viewport>/summary.json`);
}

main().catch((e) => {
  console.error(firstLine(e));
  process.exit(1);
});
