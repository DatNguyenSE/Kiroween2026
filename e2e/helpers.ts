import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { CREATOR, SPIRIT } from "../lib/config";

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
// Player (gift box sprint: every card starts at scene `box`, GiftBox stage `closed`, button `open-box`)
// ---------------------------------------------------------------------------------------------------------

export async function scene(page: Page) {
  return page.getByTestId("player").first().getAttribute("data-scene");
}

/** Wait for a Player scene. A RegExp accepts several, e.g. /^(hand|aftermath)$/. */
export async function waitScene(page: Page, name: string | RegExp, timeout = 45_000) {
  await expect(page.getByTestId("player").first()).toHaveAttribute("data-scene", name, { timeout });
}

/**
 * Open the gift box: wait for the closed box, then press "Open the box". A click before hydration does
 * nothing, so press again while the box is still closed. Wish then lifts the lid (stage `opening`) and ends
 * on `final`; Dread locks (stage `locked`) and moves onto the lid's spirit board (scene `board`).
 * The recipient never picks a mood (Requirement 32.2).
 */
export async function openCard(page: Page) {
  const box = page.getByTestId("gift-box").first();
  await expect(box).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  await expect(page.getByTestId("box-card").first()).toBeVisible();
  await expect(async () => {
    if ((await box.getAttribute("data-stage", { timeout: 1_000 })) === "closed") await page.getByTestId("open-box").click({ timeout: 2_000 });
    await expect(box).not.toHaveAttribute("data-stage", "closed", { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}

/**
 * Load a sample card on the dev review page (`/dev/cards`, `next dev` only: Mia from Alex, so the Dread
 * word is ALEX) and open the box.
 */
export async function openSample(page: Page, occasion: "christmas" | "halloween" | "congrats", mood: "wish" | "dread") {
  await page.goto(`/dev/cards?occasion=${occasion}&mood=${mood}`);
  await expect(page.getByTestId("player").first()).toHaveAttribute("data-mood", mood, { timeout: 60_000 });
  await openCard(page);
}

/**
 * The Creator's jumpscare preview ("Preview the wrong answer") goes straight to the Hand_Scare after its
 * start control. The control is the gift box's "Open the box"; `open-letter` is accepted too while the
 * preview still uses the old gate.
 */
export async function startJumpscarePreview(page: Page) {
  await page.getByTestId("preview-jumpscare").click();
  const gate = page.getByTestId("open-box").or(page.getByTestId("open-letter")).first();
  await expect(async () => {
    const now = await scene(page);
    if (now === "hand" || now === "aftermath") return;
    if (await gate.isVisible()) await gate.click({ timeout: 2_000 });
    await expect(page.getByTestId("player").first()).toHaveAttribute("data-scene", /^(hand|aftermath)$/, { timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

/** The `--box-light` value (0 dark to 1 bright) on the Player root, or on the gift box if the root has none. */
export async function boxLight(page: Page): Promise<number> {
  return page.evaluate(() => {
    const read = (sel: string) => {
      const el = document.querySelector(sel);
      return el ? getComputedStyle(el).getPropertyValue("--box-light").trim() : "";
    };
    const v = read('[data-testid="player"]') || read('[data-testid="gift-box"]');
    return v === "" ? Number.NaN : Number(v);
  });
}

/** Wait until `--box-light` settles near `value` (the Player eases it over about 600 ms). */
export async function waitLight(page: Page, value: number, message?: string) {
  await expect
    .poll(async () => Math.abs((await boxLight(page)) - value), { message: message ?? `--box-light settles at ${value}`, timeout: 5_000 })
    .toBeLessThan(0.03);
}

/**
 * `n` different letters that are not in `word`, so each one is a wrong letter wherever the spelling stands.
 * The order is fixed, so `wrongLetters(word, 3).slice(1)` continues where one earlier miss stopped.
 */
export function wrongLetters(word: string, n: number = SPIRIT.lives): string[] {
  const w = word.toUpperCase();
  const out = [..."QZJXVWKYFPBGHUDMCTNSLRIOEA"].filter((c) => !w.includes(c)).slice(0, n);
  if (out.length < n) throw new Error(`Not enough letters outside "${word}".`);
  return out;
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
 * Put the focus on the board's hidden `spirit-type` input. It is focused on mount only for fine pointers,
 * and a re-render can move focus away, so check before every letter. With `keyboard`, reach it with Tab.
 * Emulated iPhones have no Tab key in real life, and WebKit's emulation skips the hidden input when tabbing;
 * desktop WebKit and both Chromium projects still prove the Tab path.
 */
async function focusTyping(page: Page, keyboard?: boolean) {
  const input = page.getByTestId("spirit-type");
  if (await input.evaluate((el) => el === document.activeElement)) return;
  const iphone = test.info().project.name === "webkit-mobile";
  if (keyboard && !iphone) await tabTo(page, "spirit-type");
  else await input.focus();
  await expect(input).toBeFocused();
}

/**
 * Type `count` wrong letters on the lid board, each one different and not in the word, continuing from the
 * board's current `data-misses`. Before the last life, every miss must step `data-misses` on the board and
 * on the gift box and leave the board asking (the letter is rejected, the spelled letters stay). The
 * `SPIRIT.lives`-th miss ends the board with `wrong` (then the Hand_Scare).
 */
export async function missLetters(page: Page, opts: { word: string; count: number; keyboard?: boolean }) {
  const board = page.getByTestId("spirit-board");
  const start = Number((await board.getAttribute("data-misses")) ?? "0");
  const letters = wrongLetters(opts.word, start + opts.count).slice(start);
  for (let i = 0; i < letters.length; i++) {
    const n = start + i + 1;
    await focusTyping(page, opts.keyboard);
    await page.keyboard.press(letters[i]);
    if (n < SPIRIT.lives) {
      await expect(board, `miss ${n} is counted on the board`).toHaveAttribute("data-misses", String(n), { timeout: 5_000 });
      await expect(page.getByTestId("gift-box"), `miss ${n} reaches the gift box`).toHaveAttribute("data-misses", String(n), { timeout: 5_000 });
      await expect(board).toHaveAttribute("data-state", /^(asking|drifting)$/);
    } else {
      await expect.poll(() => boardOrScene(page), { message: "the last life ends the board", timeout: 5_000 }).toMatch(/^(wrong|hand|aftermath)$/);
    }
  }
}

/**
 * Wait for the spirit board in the box lid and answer it by typing into the hidden `spirit-type` input.
 * `right` spells the whole word; `wrong` types different wrong letters (not in the word) until the board's
 * lives are gone (SPIRIT.lives misses in total, counting any earlier ones), waiting for `data-misses` to
 * step 1, 2, then the board state `wrong`. With `keyboard`, the input is reached by Tab instead of
 * `focus()`. The caller then waits for the Hand_Scare (`waitHand`) and the message (`waitScareMessage`).
 */
export async function passSpirit(page: Page, opts: { answer: "right" | "wrong"; word: string; keyboard?: boolean; timeout?: number }) {
  await waitScene(page, "board", opts.timeout ?? 30_000);
  const board = page.getByTestId("spirit-board");
  await expect(board).toBeVisible();
  await expect(board).toHaveAttribute("data-progress", "0");
  await expect(board).toHaveAttribute("data-state", /^(asking|drifting)$/);
  const word = opts.word.toUpperCase();
  if (opts.answer === "right") {
    await focusTyping(page, opts.keyboard);
    // Typed in one go: a planchette left resting on a typed letter would select it again after a while.
    await page.keyboard.type(word);
    await expect.poll(() => boardOrScene(page), { message: "the board accepts the whole word" }).toMatch(/^(right|opened|hand|aftermath)$/);
  } else {
    const done = Number((await board.getAttribute("data-misses")) ?? "0");
    await missLetters(page, { word, count: SPIRIT.lives - done, keyboard: opts.keyboard });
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
 * Wait for the Hand_Scare. After the last wrong letter it starts after SPIRIT.silenceBeforeScareMs; after the
 * right word, after the GOODBYE glide (up to 2.6 s) and SPIRIT.tooEasyHoldMs.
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

/** After a wrong-word scare: "Try again" returns to a fresh lid board with all its lives (misses 0). */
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
  const board = page.getByTestId("spirit-board");
  await expect(board).toHaveAttribute("data-progress", "0");
  await expect(board).toHaveAttribute("data-misses", "0");
  await expect(page.getByTestId("gift-box")).toHaveAttribute("data-misses", "0");
  await expect(board).toHaveAttribute("data-state", /^(asking|drifting)$/);
}

/** Open a link in a fresh browser context, like a different person would. */
export async function openAsRecipient(browser: Browser, page: Page, link: string) {
  const ctx = await browser.newContext({ viewport: page.viewportSize() ?? undefined, hasTouch: false });
  const r = await ctx.newPage();
  await r.goto(link);
  return { ctx, r };
}

/** Number of <video> elements on the page that are playing. The gift box flow plays none. */
export async function playingVideos(page: Page) {
  return page.evaluate(() => Array.from(document.querySelectorAll("video")).filter((v) => !v.paused && !v.ended).length);
}

/**
 * True when visible text counts tries or lives ("3 tries", "2 lives left", "attempts remaining", hearts).
 * The Dread board never shows how many tries are left (51.4).
 */
export async function showsLivesIndicator(page: Page): Promise<string | null> {
  const text = await page.getByTestId("player").first().innerText();
  const m = /\b\d+\s*(tries|try|lives|life|attempts?|chances?)\b|\b(tries|lives|attempts|chances)\s*(left|remaining)\b|[♥❤♡]/i.exec(text);
  return m ? m[0] : null;
}
