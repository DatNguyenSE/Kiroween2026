import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { CREATOR, RITUAL, SPIRIT } from "../lib/config";

export const fixture = (name: string) => path.join(process.cwd(), "fixtures", name);
export const DAY = 24 * 60 * 60 * 1000;

export async function setClockOffset(page: Page, offsetMs: number | null) {
  const res = await page.request.post("/api/test/clock", { data: { offsetMs } });
  expect(res.ok()).toBeTruthy();
}

/** Absolute URL on the e2e server, for links opened in a fresh browser context. */
export function absolute(pathname: string): string {
  const base = test.info().project.use.baseURL ?? `http://localhost:${process.env.E2E_PORT ?? 3100}`;
  return new URL(pathname, base).toString();
}

// ---------------------------------------------------------------------------------------------------------
// Creator
// ---------------------------------------------------------------------------------------------------------

export type Step = "who" | "words" | "clips" | "style" | "seal";
const ORDER: Step[] = ["who", "words", "clips", "style", "seal"];

/** The steps of the Creator in its current mood. Dread skips the clips step (spirit board sprint, wave B). */
async function stepOrder(page: Page): Promise<Step[]> {
  const mood = await page.getByTestId("creator").getAttribute("data-mood");
  return mood === "dread" ? ORDER.filter((s) => s !== "clips") : ORDER;
}

/** Move the Creator to a step. Steps open in order, so walk forward with Next and back with the rail. */
export async function goToStep(page: Page, target: Step) {
  const order = await stepOrder(page);
  if (!order.includes(target)) throw new Error(`The ${await page.getByTestId("creator").getAttribute("data-mood")} Creator has no "${target}" step.`);
  const now = (await page.getByTestId("creator").getAttribute("data-step")) as Step;
  if (now === target) return;
  if (order.indexOf(target) < order.indexOf(now)) await page.getByTestId(`step-${target}`).click();
  else {
    for (let i = order.indexOf(now); i < order.indexOf(target); i++) {
      await page.getByTestId("step-next").click();
      await expect(page.getByTestId("creator")).toHaveAttribute("data-step", order[i + 1]);
    }
  }
  await expect(page.getByTestId("creator")).toHaveAttribute("data-step", target);
}

export async function fillBasics(
  page: Page,
  opts: { recipient: string; occasion?: string; sender?: string; anonymous?: boolean; mood?: "wish" | "dread"; spiritWord?: string; spiritClue?: string },
) {
  // Most scenarios exercise the scare, so they use the Dread creator (Requirement 31).
  const mood = opts.mood ?? "dread";
  await page.goto(mood === "dread" ? "/create?mood=dread" : "/create");
  // Typing before React hydrates would be wiped by hydration.
  await expect(page.getByTestId("creator")).toHaveAttribute("data-hydrated", "true", { timeout: 60_000 });
  await page.getByTestId(`occasion-${opts.occasion ?? "congrats"}`).check({ force: true });
  await page.getByTestId("recipient-name").fill(opts.recipient);
  await goToStep(page, "words");
  if (opts.anonymous) await page.getByTestId("anonymous").check();
  else if (opts.sender) await page.getByTestId("sender-name").fill(opts.sender);
  // The secret word and the clue sit in the Dread words step (45).
  if (opts.spiritWord !== undefined) await page.getByTestId("spirit-word").fill(opts.spiritWord);
  if (opts.spiritClue !== undefined) await page.getByTestId("spirit-clue-input").fill(opts.spiritClue);
}

/** Upload a clip through the Creator. Wish only: the Dread Creator has no clips step; use `apiUpload` there. */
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

// ---------------------------------------------------------------------------------------------------------
// Server API (uploads and publishing without the Creator UI)
// ---------------------------------------------------------------------------------------------------------

export interface UploadStatusBody {
  assetId: string;
  status: "uploading" | "processing" | "safe" | "rejected";
  message: string | null;
  durationMs: number | null;
  measurements: {
    before: { integratedLufs: number | null; truePeakDbtp: number | null; shortTermMaxLufs: number | null };
    after: { integratedLufs: number | null; truePeakDbtp: number | null; shortTermMaxLufs: number | null };
    appliedGainDb: number | null;
  } | null;
  previewSrc: string | null;
}

export interface ApiUpload {
  assetId: string;
  secret: string;
  status: UploadStatusBody;
}

/**
 * Upload a fixture the way the Creator's uploader does (sign, PUT to the signed target, complete), through
 * `page.request`. `complete` processes the clip synchronously, so the result is final (safe or rejected).
 */
export async function apiUpload(page: Page, slot: "greeting" | "scare", file: string): Promise<ApiUpload> {
  const bytes = fs.readFileSync(fixture(file));
  const mime = file.endsWith(".webm") ? "video/webm" : "video/mp4";
  const sign = await page.request.post("/api/uploads/sign", { data: { slot, mime, bytes: bytes.length } });
  expect(sign.status(), await sign.text()).toBe(201);
  const signed = (await sign.json()) as { assetId: string; secret: string; upload: { method: "PUT"; url: string; headers: Record<string, string> } };
  const put = await page.request.fetch(signed.upload.url, { method: "PUT", headers: signed.upload.headers, data: bytes });
  expect(put.ok(), await put.text()).toBeTruthy();
  const done = await page.request.post("/api/uploads/complete", { data: { assetId: signed.assetId, secret: signed.secret }, timeout: 150_000 });
  expect(done.status(), await done.text()).toBe(200);
  return { assetId: signed.assetId, secret: signed.secret, status: (await done.json()) as UploadStatusBody };
}

export type ApiSlot = { kind: "template"; templateId: string } | { kind: "upload"; mediaAssetId: string; secret: string };
export const uploadSlotInput = (u: ApiUpload): ApiSlot => ({ kind: "upload", mediaAssetId: u.assetId, secret: u.secret });

export interface ApiCardInput {
  mood?: "wish" | "dread";
  occasion?: string;
  recipientName?: string;
  senderName?: string;
  anonymous?: boolean;
  openingText?: string;
  finalMessage?: string;
  greeting?: ApiSlot;
  /** Defaults to the occasion's Dread Template for Dread; pass null to send no scare slot. */
  scare?: ApiSlot | null;
  spiritWord?: string;
  spiritClue?: string;
  publishRequestId?: string;
  /** Sent only to prove the server ignores it (6.3). */
  timedDurationMs?: number;
}

export const newRequestId = (tag = "e2e") => `${tag}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`.padEnd(26, "0").slice(0, 64);

/** POST /api/cards with sensible defaults (a Congrats card for Mia from Alex). Returns the raw response. */
export async function apiPublishRaw(page: Page, input: ApiCardInput = {}) {
  const mood = input.mood ?? "dread";
  const occasion = input.occasion ?? "congrats";
  const data: Record<string, unknown> = {
    publishRequestId: input.publishRequestId ?? newRequestId(),
    mood,
    recipientName: input.recipientName ?? "Mia",
    occasion,
    openingText: input.openingText ?? "Congratulations, Mia!",
    finalMessage: input.finalMessage ?? "So proud of you, Mia.",
    senderName: input.senderName ?? "Alex",
    anonymous: input.anonymous ?? false,
    greeting: input.greeting ?? { kind: "template", templateId: `${occasion}-${mood}` },
  };
  const scare = input.scare === undefined ? (mood === "dread" ? { kind: "template", templateId: `${occasion}-dread` } : null) : input.scare;
  if (scare) data.scare = scare;
  if (input.spiritWord !== undefined) data.spiritWord = input.spiritWord;
  if (input.spiritClue !== undefined) data.spiritClue = input.spiritClue;
  if (input.timedDurationMs !== undefined) data.timedDurationMs = input.timedDurationMs;
  return page.request.post("/api/cards", { data });
}

/** Publish through the API and return the absolute Card_Link. */
export async function apiPublish(page: Page, input: ApiCardInput = {}): Promise<string> {
  const res = await apiPublishRaw(page, input);
  expect(res.status(), await res.text()).toBe(201);
  const { token } = (await res.json()) as { token: string };
  return absolute(`/c/${token}`);
}

// ---------------------------------------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------------------------------------

export async function scene(page: Page) {
  return page.getByTestId("player").first().getAttribute("data-scene");
}

/** Wait for a Player scene. A RegExp accepts several, e.g. /^(greeting|card)$/ for "playing" on any Template kind. */
export async function waitScene(page: Page, name: string | RegExp, timeout = 45_000) {
  await expect(page.getByTestId("player").first()).toHaveAttribute("data-scene", name, { timeout });
}

/**
 * Load a sample card on the dev review page (`/dev/cards`, `next dev` only: Mia from Alex, so the Dread
 * word is ALEX) and open the letter. A click before hydration does nothing, so press again until it opens.
 */
export async function openSample(page: Page, occasion: "christmas" | "halloween" | "congrats", mood: "wish" | "dread") {
  await page.goto(`/dev/cards?occasion=${occasion}&mood=${mood}`);
  const player = page.getByTestId("player").first();
  await expect(player).toHaveAttribute("data-mood", mood, { timeout: 60_000 });
  await expect(async () => {
    if ((await player.getAttribute("data-scene")) === "sealed") await page.getByTestId("open-letter").click({ timeout: 2_000 });
    await expect(player).not.toHaveAttribute("data-scene", "sealed", { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}

export type RitualKind = "unwrap" | "knock" | "popper";

/**
 * Pass the Wish Ritual between the greeting and the ending (Requirement 41): wait for scene `ritual` and
 * perform the gesture on `ritual-action` (RITUAL.knocks presses for the knock, one press for unwrap and
 * popper). With `keyboard`, every press is Enter on the focused control. Returns the ritual kind; the reward
 * then runs RITUAL.rewardMs before `final`. Dread cards have no ritual any more: use `passSpirit`.
 */
export async function passRitual(page: Page, opts: { mood?: "wish"; keyboard?: boolean; timeout?: number } = {}): Promise<RitualKind> {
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
  return kind;
}

/** A letter that is not the first letter of `word`, so the first keystroke is wrong. */
export function wrongLetter(word: string): string {
  return [..."QZXJV"].find((c) => c !== word.toUpperCase()[0])!;
}

/** The board's data-state, or the Player scene once the board is gone. */
const boardOrScene = (page: Page) =>
  page.evaluate(
    () =>
      document.querySelector('[data-testid="spirit-board"]')?.getAttribute("data-state") ??
      document.querySelector('[data-testid="player"]')?.getAttribute("data-scene") ??
      "",
  );

/**
 * Wait for the spirit board and answer it by typing into the hidden `spirit-type` input (focused explicitly:
 * the board focuses it on mount only for fine pointers). `right` spells the whole word; `wrong` types one
 * wrong first letter. With `keyboard`, the input is reached by Tab instead of `focus()`. The caller then
 * waits for the Hand_Scare (`waitHand`) and the message (`waitScareMessage`).
 */
export async function passSpirit(page: Page, opts: { answer: "right" | "wrong"; word: string; keyboard?: boolean; timeout?: number }) {
  await waitScene(page, "board", opts.timeout ?? 30_000);
  const board = page.getByTestId("spirit-board");
  await expect(board).toBeVisible();
  await expect(board).toHaveAttribute("data-progress", "0");
  await expect(board).toHaveAttribute("data-state", /^(asking|drifting)$/);
  const input = page.getByTestId("spirit-type");
  // Emulated iPhones have no Tab key in real life, and WebKit's emulation skips the hidden input when tabbing;
  // desktop WebKit and both Chromium projects still prove the Tab path.
  const iphone = test.info().project.name === "webkit-mobile";
  if (opts.keyboard && !iphone) await tabTo(page, "spirit-type");
  else await input.focus();
  await expect(input).toBeFocused();
  const word = opts.word.toUpperCase();
  if (opts.answer === "right") {
    await page.keyboard.type(word);
    await expect.poll(() => boardOrScene(page), { message: "the board accepts the whole word" }).toMatch(/^(right|opened|hand|aftermath)$/);
  } else {
    await page.keyboard.press(wrongLetter(word));
    await expect.poll(() => boardOrScene(page), { message: "the board takes the wrong letter" }).toMatch(/^(wrong|hand|aftermath)$/);
  }
}

/** Press Tab until the element with this test id has focus (at most 80 presses). */
export async function tabTo(page: Page, testId: string) {
  for (let i = 0; i < 80; i++) {
    if ((await page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? null)) === testId) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached ${testId}.`);
}

/**
 * Wait for the Hand_Scare. After a wrong letter it starts after SPIRIT.silenceBeforeScareMs; after the right
 * word, after the GOODBYE glide (up to 2.6 s) and SPIRIT.tooEasyHoldMs.
 */
export async function waitHand(page: Page, kind: "wrong" | "tooEasy") {
  const hand = page.getByTestId("hand-scare");
  await expect(hand).toBeAttached({ timeout: SPIRIT.silenceBeforeScareMs + SPIRIT.tooEasyHoldMs + 15_000 });
  await expect(hand).toHaveAttribute("data-kind", kind);
  await expect(hand).toHaveAttribute("data-render", /^(3d|2d)$/);
  return hand;
}

export function impactLineFor(kind: "wrong" | "tooEasy", name: string) {
  // The overlay drops a leading "the " so the line reads naturally ("Wrong, Kiroween judges.").
  const n = name.replace(/^the\s+/i, "");
  return kind === "wrong" ? `Wrong, ${n}.` : `Did you really think it would be that easy, ${n}?`;
}

/**
 * Wait for the ImpactOverlay message (after impact 1500 ms and black 450 ms). The 3D hand can take up to 3 s
 * to load before the 2D fallback, then 2.15 s to the slam, so the overlay gets a generous timeout.
 */
export async function waitScareMessage(page: Page, kind: "wrong" | "tooEasy", recipientName?: string) {
  const overlay = page.getByTestId("impact-overlay");
  await expect(overlay).toBeAttached({ timeout: 25_000 });
  await expect(overlay).toHaveAttribute("data-kind", kind);
  await expect(overlay).toHaveAttribute("data-phase", "message", { timeout: 10_000 });
  if (recipientName) await expect(overlay.getByRole("heading")).toHaveText(impactLineFor(kind, recipientName));
  await expect(page.getByTestId("scare-read")).toBeVisible();
  if (kind === "wrong") await expect(page.getByTestId("scare-retry")).toBeVisible();
  else await expect(page.getByTestId("scare-retry")).toHaveCount(0);
  return overlay;
}

/** After the scare message: "Read the letter" goes to the final card. With `keyboard`, Enter on the focused button. */
export async function readAfterScare(page: Page, opts: { kind?: "wrong" | "tooEasy"; keyboard?: boolean } = {}) {
  await waitScareMessage(page, opts.kind ?? "wrong");
  const read = page.getByTestId("scare-read");
  if (opts.keyboard) {
    // The first button takes focus; Tab stays inside the two buttons.
    if (opts.kind !== "tooEasy") {
      await expect(page.getByTestId("scare-retry")).toBeFocused();
      await page.keyboard.press("Tab");
    }
    await expect(read).toBeFocused();
    await page.keyboard.press("Enter");
  } else {
    await read.click();
  }
  await waitScene(page, "final", 10_000);
  await expect(page.getByTestId("impact-overlay")).toHaveCount(0);
}

/** After a wrong-letter scare: "Try again" returns to a fresh spirit board. */
export async function retryAfterScare(page: Page, opts: { keyboard?: boolean } = {}) {
  await waitScareMessage(page, "wrong");
  const retry = page.getByTestId("scare-retry");
  if (opts.keyboard) {
    await expect(retry).toBeFocused();
    await page.keyboard.press("Enter");
  } else {
    await retry.click();
  }
  await waitScene(page, "board", 10_000);
  await expect(page.getByTestId("impact-overlay")).toHaveCount(0);
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-progress", "0");
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-state", /^(asking|drifting)$/);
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

/** Number of <video> elements on the page that are playing. Dread cards play none (spirit board sprint). */
export async function playingVideos(page: Page) {
  return page.evaluate(() => Array.from(document.querySelectorAll("video")).filter((v) => !v.paused && !v.ended).length);
}

/** Wait until a clip really plays, so the autoplay outcome (sound on, or the muted fallback) has settled. */
export async function waitVideoPlaying(page: Page, testId: string, minSeconds = 0.2, timeout = 15_000) {
  await expect.poll(async () => page.getByTestId(testId).evaluate((v: HTMLVideoElement) => v.currentTime), { timeout }).toBeGreaterThan(minSeconds);
}

/** Open the sealed letter. The recipient never picks a mood (Requirement 32.2). */
export async function openLetter(page: Page) {
  await page.getByTestId("open-letter").click();
}
