import path from "node:path";
import { expect, type Browser, type Page } from "@playwright/test";

export const fixture = (name: string) => path.join(process.cwd(), "fixtures", name);
export const DAY = 24 * 60 * 60 * 1000;

export async function setClockOffset(page: Page, offsetMs: number | null) {
  const res = await page.request.post("/api/test/clock", { data: { offsetMs } });
  expect(res.ok()).toBeTruthy();
}

export type Step = "who" | "words" | "clips" | "style" | "seal";
const ORDER: Step[] = ["who", "words", "clips", "style", "seal"];

/** Move the Creator to a step. Steps open in order, so walk forward with Next and back with the rail. */
export async function goToStep(page: Page, target: Step) {
  const now = (await page.getByTestId("creator").getAttribute("data-step")) as Step;
  if (now === target) return;
  if (ORDER.indexOf(target) < ORDER.indexOf(now)) await page.getByTestId(`step-${target}`).click();
  else {
    for (let i = ORDER.indexOf(now); i < ORDER.indexOf(target); i++) {
      await page.getByTestId("step-next").click();
      await expect(page.getByTestId("creator")).toHaveAttribute("data-step", ORDER[i + 1]);
    }
  }
  await expect(page.getByTestId("creator")).toHaveAttribute("data-step", target);
}

export async function fillBasics(page: Page, opts: { recipient: string; occasion?: string; sender?: string; anonymous?: boolean; mood?: "wish" | "dread" }) {
  // Most scenarios exercise the jumpscare, so they use the Dread creator (Requirement 31).
  await page.goto((opts.mood ?? "dread") === "dread" ? "/create?mood=dread" : "/create");
  // Typing before React hydrates would be wiped by hydration.
  await expect(page.getByTestId("creator")).toHaveAttribute("data-hydrated", "true", { timeout: 60_000 });
  await page.getByTestId(`occasion-${opts.occasion ?? "anniversary"}`).check({ force: true });
  await page.getByTestId("recipient-name").fill(opts.recipient);
  await goToStep(page, "words");
  if (opts.anonymous) await page.getByTestId("anonymous").check();
  else if (opts.sender) await page.getByTestId("sender-name").fill(opts.sender);
}

export async function uploadSlot(page: Page, slot: "greeting" | "scare", file: string) {
  await goToStep(page, "clips");
  const radio = page.getByTestId(`${slot}-upload`);
  // The radio is a transparent overlay on its chip; click it directly and retry if a re-render swallowed the click.
  await expect(async () => {
    if (!(await radio.isChecked())) await radio.click({ force: true });
    await expect(radio).toBeChecked({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await page.getByTestId(`${slot}-file`).setInputFiles(fixture(file));
}

export async function waitReady(page: Page, slot: "greeting" | "scare") {
  await expect(page.getByTestId(`${slot}-status`)).toHaveAttribute("data-phase", /safe|rejected|failed/, { timeout: 90_000 });
}

export async function publish(page: Page): Promise<string> {
  await goToStep(page, "seal");
  await page.getByTestId("publish").click();
  await expect(page.getByTestId("share-panel")).toBeVisible();
  return page.getByTestId("card-link").inputValue();
}

export async function scene(page: Page) {
  return page.getByTestId("player").first().getAttribute("data-scene");
}

export async function waitScene(page: Page, name: string, timeout = 45_000) {
  await expect(page.getByTestId("player").first()).toHaveAttribute("data-scene", name, { timeout });
}

/** Open a link in a fresh browser context, like a different person would. */
export async function openAsRecipient(browser: Browser, page: Page, link: string) {
  const ctx = await browser.newContext({ viewport: page.viewportSize() ?? undefined, hasTouch: false });
  const r = await ctx.newPage();
  await r.goto(link);
  return { ctx, r };
}

export async function videoState(page: Page, testId: string) {
  return page.getByTestId(testId).evaluate((v: HTMLVideoElement) => ({ paused: v.paused, muted: v.muted, time: v.currentTime, src: v.currentSrc, ready: v.readyState }));
}

/** Open the sealed letter. The tap starts the greeting; the recipient never picks a mood (Requirement 32.2). */
export async function openLetter(page: Page) {
  await page.getByTestId("open-letter").click();
}
