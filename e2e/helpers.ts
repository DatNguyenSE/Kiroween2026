import path from "node:path";
import { expect, type Browser, type Page } from "@playwright/test";
import { CREATOR, RITUAL } from "../lib/config";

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
  await page.getByTestId(`occasion-${opts.occasion ?? "congrats"}`).check({ force: true });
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
  // Dread seals by holding the control (Hold_To_Seal, Requirement 43.1); Wish keeps a plain click.
  if ((await page.getByTestId("creator").getAttribute("data-mood")) === "dread") {
    await page.getByTestId("publish").click({ delay: CREATOR.holdToSealMs + 300 });
  } else {
    await page.getByTestId("publish").click();
  }
  await expect(page.getByTestId("share-panel")).toBeVisible();
  return page.getByTestId("card-link").inputValue();
}

export async function scene(page: Page) {
  return page.getByTestId("player").first().getAttribute("data-scene");
}

/** Wait for a Player scene. A RegExp accepts several, e.g. /^(greeting|card)$/ for "playing" on any Template kind. */
export async function waitScene(page: Page, name: string | RegExp, timeout = 45_000) {
  await expect(page.getByTestId("player").first()).toHaveAttribute("data-scene", name, { timeout });
}

export type RitualKind = "unwrap" | "knock" | "popper";

/**
 * Pass the Ritual between the greeting and the ending (Requirement 41): wait for scene `ritual`, perform the
 * gesture on `ritual-action` (RITUAL.knocks presses for the knock, one press for unwrap and popper), and for
 * Dread press `ritual-again` once it appears after the fake-out. With `keyboard`, every press is Enter on the
 * focused control. Returns the ritual kind. Callers wait for the next scene themselves: Wish goes to `final`
 * after RITUAL.rewardMs; Dread goes to `jumpscare` (video) or back to `card` (animated card).
 */
export async function passRitual(page: Page, opts: { mood: "wish" | "dread"; keyboard?: boolean; timeout?: number }): Promise<RitualKind> {
  await waitScene(page, "ritual", opts.timeout ?? 45_000);
  const ritual = page.getByTestId("ritual");
  await expect(ritual).toHaveAttribute("data-step", "wait");
  const kind = (await ritual.getAttribute("data-ritual")) as RitualKind;
  expect(["unwrap", "knock", "popper"], "data-ritual names a known ritual").toContain(kind);
  const action = page.getByTestId("ritual-action");
  const presses = kind === "knock" ? RITUAL.knocks : 1;
  for (let i = 0; i < presses; i++) {
    if (opts.keyboard) {
      // The control takes focus when the ritual appears and keeps it between knocks (41.13).
      await expect(action).toBeFocused();
      await page.keyboard.press("Enter");
    } else {
      await action.click();
    }
  }
  // The gesture is complete once the ritual leaves `wait` (or is already gone).
  await expect(page.locator('[data-testid="ritual"][data-step="wait"]')).toHaveCount(0);
  if (opts.mood === "wish") return kind;
  const again = page.getByTestId("ritual-again");
  await expect(again).toBeVisible({ timeout: RITUAL.fakeoutMs + 10_000 });
  if (opts.keyboard) {
    await expect(again).toBeFocused();
    await page.keyboard.press("Enter");
  } else {
    await again.click();
  }
  return kind;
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

/** Wait until a clip really plays, so the autoplay outcome (sound on, or the muted fallback) has settled. */
export async function waitVideoPlaying(page: Page, testId: string, minSeconds = 0.2, timeout = 15_000) {
  await expect.poll(async () => page.getByTestId(testId).evaluate((v: HTMLVideoElement) => v.currentTime), { timeout }).toBeGreaterThan(minSeconds);
}

/** Open the sealed letter. The tap starts the greeting; the recipient never picks a mood (Requirement 32.2). */
export async function openLetter(page: Page) {
  await page.getByTestId("open-letter").click();
}
