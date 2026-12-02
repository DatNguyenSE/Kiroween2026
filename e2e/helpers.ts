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
// Player (wooden box, rituals-contract.md "Wooden box and the lying demon" and "Wooden box, wave 2")
//
// Every card starts at scene `box`: `wood-box[data-stage=closed]` with the `box-card` and `open-box`.
//   Wish:  open-box -> stage `opening` -> scene `final`.
//   Dread: open-box -> scene `locked` -> scene `keyLocked` (`key-modal[data-state=locked]`, `key-input`
//          disabled) -> `key-summon` -> scene `board` (`spirit-board[data-phase=demon]`, the demon spells the
//          word reversed) -> `data-phase=entry` -> N letters:
//            right -> scene `keyOpen` (`key-modal[data-state=unlocked]`) -> the word in `key-input`, `key-submit`
//                     -> scene `lettered` -> hand `tooEasy` -> overlay with only `scare-read` -> `final`
//            wrong (board or key) -> hand `wrong` -> overlay with only `scare-retry` -> scene `board` again.
//   No `skip` anywhere in Dread; `sound-toggle` stays.
// ---------------------------------------------------------------------------------------------------------

export type DreadAnswer = "right" | "wrong-board" | "wrong-key";

export async function scene(page: Page) {
  return page.getByTestId("player").first().getAttribute("data-scene");
}

/** Wait for a Player scene. A RegExp accepts several, e.g. /^(hand|aftermath)$/. */
export async function waitScene(page: Page, name: string | RegExp, timeout = 45_000) {
  await expect(page.getByTestId("player").first()).toHaveAttribute("data-scene", name, { timeout });
}

/** A–Z only, uppercase (the same rule as the board and the key). */
export const normWord = (word: string) =>
  word
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");

/** The demon's lie: the word reversed (POD -> DOP). */
export const reversed = (word: string) => [...normWord(word)].reverse().join("");

/** How long the demon spells (SpiritBoard: 700 ms lead, 900 ms per letter, 800 ms tail). */
export const demonMs = (word: string) => 700 + 900 * normWord(word).length + 800;

/**
 * Wait for the closed wooden box (both moods look the same here) and press "Open the box". A click before
 * hydration does nothing, so press again while the Player is still at scene `box`.
 */
export async function openCard(page: Page) {
  const box = page.getByTestId("wood-box").first();
  await expect(box).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  await expect(box).toHaveAttribute("data-render", /^(3d|2d)$/);
  await expect(page.getByTestId("box-card").first()).toBeVisible();
  const player = page.getByTestId("player").first();
  await expect(async () => {
    if ((await player.getAttribute("data-scene", { timeout: 1_000 })) === "box") await page.getByTestId("open-box").click({ timeout: 2_000 });
    await expect(player).not.toHaveAttribute("data-scene", "box", { timeout: 1_000 });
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

/** Dread: the locked key modal after the box refuses to open. The key input cannot be used yet. */
export async function waitKeyLocked(page: Page) {
  await waitScene(page, "keyLocked", 20_000);
  const modal = page.getByTestId("key-modal");
  await expect(modal).toHaveAttribute("data-state", "locked");
  await expect(page.getByTestId("key-input")).toBeDisabled();
  await expect(page.getByTestId("key-summon")).toHaveText("Summon the demon");
  await expect(page.getByTestId("key-submit")).toHaveCount(0);
  return modal;
}

/**
 * Dread, from the locked key modal: "Summon the demon" -> scene `board` with the demon spelling
 * (`data-phase=demon`). With `keyboard`, Enter on the focused summon button.
 */
export async function summonDemon(page: Page, opts: { keyboard?: boolean } = {}) {
  await waitKeyLocked(page);
  const summon = page.getByTestId("key-summon");
  if (opts.keyboard) {
    await expect(summon).toBeFocused();
    await page.keyboard.press("Enter");
  } else {
    await summon.click();
  }
  await waitScene(page, "board", 10_000);
  await expect(page.getByTestId("key-modal")).toHaveCount(0);
  const board = page.getByTestId("spirit-board");
  await expect(board).toBeVisible();
  await expect(board).toHaveAttribute("data-variant", "table");
  return board;
}

/** Wait until the demon has spelled and let go of the planchette (`data-phase=entry`). Returns its lie. */
export async function waitDemonDone(page: Page, word: string): Promise<string> {
  const board = page.getByTestId("spirit-board");
  await expect(board).toHaveAttribute("data-phase", "entry", { timeout: demonMs(word) + 10_000 });
  await expect(board).toHaveAttribute("data-entered", "");
  const lie = ((await page.getByTestId("spirit-demon").textContent()) ?? "").replace(/^.*?:/, "").replace(/[^A-Z]/g, "");
  return lie;
}

/**
 * Put the focus on the board's hidden `spirit-type` input. A re-render can move focus away, so check first.
 * With `keyboard`, reach it with Tab. Emulated iPhones have no Tab key in real life, and WebKit's emulation
 * skips the hidden input when tabbing; desktop WebKit and both Chromium projects still prove the Tab path.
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
 * Enter `value` on the board after the demon (exactly N letters; the board does not judge them one by one).
 * `type` (default) types into the hidden `spirit-type` input in one go (a planchette left resting on a letter
 * would select it again after a while); `tap` activates the letter buttons. With `keyboard`, Tab reaches the
 * input. Waits until the board has all N letters.
 */
export async function enterOnBoard(page: Page, value: string, opts: { how?: "type" | "tap"; keyboard?: boolean } = {}) {
  const board = page.getByTestId("spirit-board");
  await expect(board).toHaveAttribute("data-phase", "entry", { timeout: 20_000 });
  const v = normWord(value);
  if (opts.how === "tap") {
    // The planchette can rest over a letter; dispatch the click on the letter button itself.
    for (const ch of v) await page.getByTestId(`spirit-letter-${ch}`).dispatchEvent("click");
  } else {
    await focusTyping(page, opts.keyboard);
    await page.keyboard.type(v);
  }
  // The board leaves the screen soon after the N-th letter, so accept the next scene too.
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            document.querySelector('[data-testid="spirit-board"]')?.getAttribute("data-entered") ??
            `scene:${document.querySelector('[data-testid="player"]')?.getAttribute("data-scene") ?? ""}`,
        ),
      { message: `the board takes ${v}`, timeout: 5_000 },
    )
    .toMatch(new RegExp(`^(${v}|scene:(keyOpen|hand|aftermath))$`));
}

/**
 * Dread: the unlocked key modal (scene `keyOpen`). Types `value` into `key-input` and submits. With
 * `keyboard`, the input must already have focus and Enter submits; otherwise `key-submit` is clicked.
 */
export async function enterKey(page: Page, value: string, opts: { keyboard?: boolean } = {}) {
  await waitScene(page, "keyOpen", 10_000);
  await expect(page.getByTestId("key-modal")).toHaveAttribute("data-state", "unlocked");
  const input = page.getByTestId("key-input");
  await expect(input).toBeEnabled();
  await expect(page.getByTestId("key-summon")).toHaveCount(0);
  await expect(page.getByTestId("key-submit")).toHaveText("Open the box");
  if (opts.keyboard) {
    await expect(input).toBeFocused();
    await page.keyboard.type(value);
    await expect(input).toHaveValue(normWord(value));
    await page.keyboard.press("Enter");
  } else {
    await input.fill(value);
    await expect(input).toHaveValue(normWord(value));
    await page.getByTestId("key-submit").click();
  }
}

/** A wrong N-letter answer for the board: the demon's reversed word (the trap), unless that is the word. */
export function trapAnswer(word: string): string {
  const w = normWord(word);
  const lie = reversed(w);
  return lie !== w ? lie : wrongLetters(w, w.length).join("");
}

/**
 * The whole Dread flow from wherever it stands (scene `keyLocked` after `openCard`, or `board` after Try
 * again) to the Hand_Scare:
 *   right       the word on the board, the word as the key -> `lettered` -> hand `tooEasy`
 *   wrong-board the demon's reversed word on the board -> hand `wrong`
 *   wrong-key   the word on the board, a wrong key -> hand `wrong`
 * Asserts there is no Skip control on the way. Returns the hand and the demon's lie.
 */
export async function passDread(page: Page, opts: { word: string; answer: DreadAnswer; keyboard?: boolean; how?: "type" | "tap" }) {
  const word = normWord(opts.word);
  await waitScene(page, /^(locked|keyLocked|board)$/, 30_000);
  if ((await scene(page)) !== "board") {
    await waitScene(page, "keyLocked", 20_000);
    await expect(page.getByTestId("skip"), "no Skip in Dread (key modal)").toHaveCount(0);
    await summonDemon(page, { keyboard: opts.keyboard });
  }
  await expect(page.getByTestId("skip"), "no Skip in Dread (board)").toHaveCount(0);
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
  const lie = await waitDemonDone(page, word);
  if (opts.answer === "wrong-board") {
    await enterOnBoard(page, trapAnswer(word), { how: opts.how, keyboard: opts.keyboard });
    return { hand: await waitHand(page, "wrong"), lie };
  }
  await enterOnBoard(page, word, { how: opts.how, keyboard: opts.keyboard });
  await expect(page.getByTestId("skip"), "no Skip in Dread (unlocked key)").toHaveCount(0);
  if (opts.answer === "wrong-key") {
    await enterKey(page, wrongLetters(word, word.length).join(""), { keyboard: opts.keyboard });
    return { hand: await waitHand(page, "wrong"), lie };
  }
  await enterKey(page, word, { keyboard: opts.keyboard });
  await waitScene(page, "lettered", 10_000);
  await expect(page.getByTestId("wood-box")).toHaveAttribute("data-stage", "lettered");
  return { hand: await waitHand(page, "tooEasy"), lie };
}

/**
 * `n` different letters that are not in `word`, so the result can never equal the word. The order is fixed.
 */
export function wrongLetters(word: string, n: number = SPIRIT.lives): string[] {
  const w = word.toUpperCase();
  const out = [..."QZJXVWKYFPBGHUDMCTNSLRIOEA"].filter((c) => !w.includes(c)).slice(0, n);
  if (out.length < n) throw new Error(`Not enough letters outside "${word}".`);
  return out;
}

/**
 * The Creator's jumpscare preview ("Preview the wrong answer") goes straight to the Hand_Scare after the
 * box's "Open the box".
 */
export async function startJumpscarePreview(page: Page) {
  await page.getByTestId("preview-jumpscare").click();
  const gate = page.getByTestId("open-box").first();
  await expect(async () => {
    const now = await scene(page);
    if (now === "hand" || now === "aftermath") return;
    if (await gate.isVisible()) await gate.click({ timeout: 2_000 });
    await expect(page.getByTestId("player").first()).toHaveAttribute("data-scene", /^(hand|aftermath)$/, { timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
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
 * Wait for the Hand_Scare. A wrong answer brings it after SPIRIT.silenceBeforeScareMs; the right key after
 * the lid opens and SPIRIT.tooEasyHoldMs.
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
 * Dread: `wrong` offers ONLY "Try again", `tooEasy` ONLY "Read the letter". Never a Skip.
 */
export async function waitScareMessage(page: Page, kind: "wrong" | "tooEasy", recipientName?: string) {
  const overlay = page.getByTestId("impact-overlay");
  await expect(overlay).toBeAttached({ timeout: 25_000 });
  await expect(overlay).toHaveAttribute("data-kind", kind);
  await expect(overlay).toHaveAttribute("data-phase", "message", { timeout: 10_000 });
  if (recipientName) await expect(overlay.getByRole("heading")).toHaveText(impactLineFor(kind, recipientName));
  if (kind === "wrong") {
    await expect(page.getByTestId("scare-retry")).toBeVisible();
    await expect(page.getByTestId("scare-retry")).toHaveText("Try again");
    await expect(page.getByTestId("scare-read")).toHaveCount(0);
  } else {
    await expect(page.getByTestId("scare-read")).toBeVisible();
    await expect(page.getByTestId("scare-read")).toHaveText("Read the letter");
    await expect(page.getByTestId("scare-retry")).toHaveCount(0);
  }
  await expect(page.getByTestId("skip"), "no Skip on the scare message").toHaveCount(0);
  return overlay;
}

/** After the right key's scare (`tooEasy`): "Read the letter" goes to the final card. With `keyboard`, Enter on the focused button. */
export async function readAfterScare(page: Page, opts: { keyboard?: boolean } = {}) {
  await waitScareMessage(page, "tooEasy");
  const read = page.getByTestId("scare-read");
  if (opts.keyboard) {
    await expect(read).toBeFocused();
    await page.keyboard.press("Enter");
  } else {
    await read.click();
  }
  await waitScene(page, "final", 10_000);
  await expect(page.getByTestId("impact-overlay")).toHaveCount(0);
}

/** After a wrong answer's scare: "Try again" returns to a fresh board where the demon spells again. */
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
  await expect(page.getByTestId("key-modal")).toHaveCount(0);
  const board = page.getByTestId("spirit-board");
  await expect(board).toHaveAttribute("data-phase", "demon");
  await expect(board).toHaveAttribute("data-progress", "0");
  await expect(page.getByTestId("skip")).toHaveCount(0);
}

/** Open a link in a fresh browser context, like a different person would. */
export async function openAsRecipient(browser: Browser, page: Page, link: string) {
  const ctx = await browser.newContext({ viewport: page.viewportSize() ?? undefined, hasTouch: false });
  const r = await ctx.newPage();
  await r.goto(link);
  return { ctx, r };
}

/** Number of <video> elements on the page that are playing. The box flow plays none. */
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

/**
 * The closed wooden box as plain data: its attributes (without data-render, which flips from the 2D poster to
 * 3D when the scene is ready), its DOM text and the card text. The 3D canvas is not compared.
 */
export async function closedBoxSnapshot(page: Page) {
  const box = page.getByTestId("wood-box");
  await expect(box).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  await expect(page.getByTestId("open-box")).toBeVisible();
  // Let the card fit its text.
  await page.waitForTimeout(400);
  return box.evaluate((el) => ({
    attrs: Array.from(el.attributes)
      .filter((a) => a.name !== "data-render")
      .map((a) => `${a.name}=${a.value}`)
      .sort(),
    text: (el as HTMLElement).innerText.replace(/\s+/g, " ").trim(),
    card: ((el.querySelector('[data-testid="box-card"]') as HTMLElement | null)?.innerText ?? "").replace(/\s+/g, " ").trim(),
  }));
}
