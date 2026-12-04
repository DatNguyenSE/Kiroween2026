import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { BOX, CREATOR, SPIRIT } from "../lib/config";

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
  // No "clips" or "style" step in either mood (team decision 2026-12-04).
  void mood;
  return ORDER.filter((s) => s !== "style" && s !== "clips");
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
  await page.getByTestId(`occasion-${opts.occasion ?? "christmas"}`).check({ force: true });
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

/** POST /api/cards with sensible defaults (a Christmas card for Mia from Alex). Returns the raw response. */
export async function apiPublishRaw(page: Page, input: ApiCardInput = {}) {
  const mood = input.mood ?? "dread";
  const occasion = input.occasion ?? "christmas";
  const data: Record<string, unknown> = {
    publishRequestId: input.publishRequestId ?? newRequestId(),
    mood,
    recipientName: input.recipientName ?? "Mia",
    occasion,
    openingText: input.openingText ?? "Merry Christmas, Mia!",
    finalMessage: input.finalMessage ?? "Love you, Mia.",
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
// Player (carton box, rituals-contract.md "Carton box sprint")
//
// Every card starts at scene `box`: `carton[data-stage=closed]` with the `box-card` and `open-box`.
//   Wish:  open-box -> scene `opening` (carton stage `opening`) -> scene `final`.
//   Dread: open-box -> `jolt` -> `keyLocked` (`key-modal[data-state=locked]`, `key-input` disabled)
//          -> `key-summon` -> `board` (carton stage `back`, `spirit-board` with `entry="spell"`: N letters)
//          a wrong word -> `backHead` (carton stage `backHead`: the far box opens and the head stares over the
//                     dimmed, inert board; no key modal) -> `hand` (kind `wrong`) -> only `scare-retry` -> `board`
//          the right word -> `boxFront` (carton stage `front`) -> `keyOpen` (`key-modal[data-state=unlocked]`)
//          -> the key in `key-input`, `key-submit`:
//            wrong -> `head` (carton stage `head`) -> `hand` (kind `wrong`) -> overlay with only `scare-retry`
//                     -> `board` again
//            right -> `lettered` -> `letterDrop` -> `head` -> `hand` (kind `tooEasy`) -> overlay with only
//                     `scare-read` -> `final` ("Prank someone else")
//   No `skip` anywhere in Dread; `sound-toggle` stays (hidden during the Hand_Scare).
// ---------------------------------------------------------------------------------------------------------

export type Occasion = "christmas" | "halloween";
export const OCCASIONS: Occasion[] = ["christmas", "halloween"];
/** `wrong-board`: a wrong word on the board (the far head). `wrong-key`: the right word, then a wrong key. */
export type DreadAnswer = "right" | "wrong-key" | "wrong-board";

/**
 * Carton stage lengths, mirrored from `CARTON_MS` in components/player/carton/CartonScene.tsx (that file
 * imports CSS, so the Node test runner cannot load it).
 */
export const CARTON = {
  jolt: 600,
  /** Wish: open, 3, 2, 1, then the letter. */
  opening: BOX.wishOpenMs + 3 * BOX.wishCountStepMs + BOX.wishBeforeLetterMs + BOX.wishLetterMs,
  front: 900,
  head: 2900,
  /** The miss shake (500 ms), then the far box cuts to the head, which stares 1.5 s. */
  backHead: 500 + 1500,
  /** Then the false calm on the board (1 s) before the hand. */
  backCalm: 1000,
  /** The box opens and the letter covers it, then vanishes. */
  lettered: 500 + SPIRIT.tooEasyHoldMs,
  /** The head after the letter: already up, a 0.5 s stare (the hand 1 s after the head). */
  headAfterLetter: 500,
  letterDrop: 1000,
} as const;

/** The hand needs up to 3 s to load its 3D scene before the 2D fallback. */
const HAND_LOAD_MS = 3_000;

export async function scene(page: Page) {
  return page.getByTestId("player").first().getAttribute("data-scene");
}

/** Wait for a Player scene. A RegExp accepts several, e.g. /^(hand|aftermath)$/. */
export async function waitScene(page: Page, name: string | RegExp, timeout = 45_000) {
  await expect(page.getByTestId("player").first()).toHaveAttribute("data-scene", name, { timeout });
}

/** Wait for a carton stage (`closed`, `jolt`, `opening`, `back`, `front`, `head`, `backHead`, `lettered`, `letterDrop`, `burst`). */
export async function waitStage(page: Page, stage: string | RegExp, timeout = 20_000) {
  await expect(page.getByTestId("carton").first()).toHaveAttribute("data-stage", stage, { timeout });
}

/** A–Z only, uppercase (the same rule as the board and the key). */
export const normWord = (word: string) =>
  word
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");

/**
 * `n` different letters that are not in `word`, so the result can never equal the word. The order is fixed.
 */
export function wrongLetters(word: string, n: number = normWord(word).length): string[] {
  const w = normWord(word);
  const out = [..."QZJXVWKYFPBGHUDMCTNSLRIOEA"].filter((c) => !w.includes(c)).slice(0, n);
  if (out.length < n) throw new Error(`Not enough letters outside "${word}".`);
  return out;
}

/** A wrong key of the right length. */
export const wrongKey = (word: string) => wrongLetters(word).join("");

/**
 * The greeting card on the table is the only control on the closed box (`box-card-turn`): the first tap holds
 * it up in the middle of the screen (carton `data-card=front`), the next turns it over (`back`), and then
 * "Open the gift" (`open-box`) shows under it. A click before hydration does nothing, so tap again until the
 * button shows. Returns the button.
 */
export async function turnCard(page: Page) {
  const carton = page.getByTestId("carton").first();
  await expect(carton).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  const open = page.getByTestId("open-box").first();
  await expect(async () => {
    const at = await carton.getAttribute("data-card", { timeout: 1_000 });
    if (at === "table" || at === "front") await page.getByTestId("box-card-turn").first().click({ timeout: 2_000 });
    await expect(carton).toHaveAttribute("data-card", "back", { timeout: 1_500 });
    await expect(open).toBeVisible({ timeout: 2_500 });
  }).toPass({ timeout: 30_000 });
  return open;
}
/**
 * Keyboard only: Enter on the focused card holds it up, Enter again turns it over, Tab reaches "Open the
 * gift", and Enter opens the box.
 */
export async function openCardByKeyboard(page: Page) {
  const carton = page.getByTestId("carton").first();
  await expect(page.getByTestId("box-card-turn")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  await expect(carton).toHaveAttribute("data-card", "front", { timeout: 5_000 });
  await page.keyboard.press("Enter");
  await expect(carton).toHaveAttribute("data-card", "back", { timeout: 5_000 });
  await expect(page.getByTestId("open-box")).toBeVisible({ timeout: 5_000 });
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 5_000 });
  await page.keyboard.press("Enter");
}
/**
 * Wait for the closed carton (both moods look the same here), turn the card and press "Open the gift". A
 * click before hydration does nothing, so press again while the Player is still at scene `box`.
 */
export async function openCard(page: Page) {
  await expect(page.getByTestId("box-card").first()).toBeVisible({ timeout: 60_000 });
  const player = page.getByTestId("player").first();
  await expect(async () => {
    if ((await player.getAttribute("data-scene", { timeout: 1_000 })) === "box") {
      const open = await turnCard(page);
      await open.click({ timeout: 2_000 });
    }
    await expect(player).not.toHaveAttribute("data-scene", "box", { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}

/**
 * Load a sample card on the dev review page (`/dev/cards`, `next dev` only: Mia from Alex, so the Dread
 * word is ALEX) and open the box.
 */
export async function openSample(page: Page, occasion: Occasion, mood: "wish" | "dread") {
  await gotoSample(page, occasion, mood);
  await openCard(page);
}

/** Load a sample card on `/dev/cards` and wait for the closed carton, without opening it. */
export async function gotoSample(page: Page, occasion: Occasion, mood: "wish" | "dread") {
  await page.goto(`/dev/cards?occasion=${occasion}&mood=${mood}`);
  await expect(page.getByTestId("player").first()).toHaveAttribute("data-mood", mood, { timeout: 60_000 });
  await waitStage(page, "closed", 60_000);
}

/** Dread: the locked key modal after the box jolts and stays shut. The key input cannot be used yet. */
export async function waitKeyLocked(page: Page) {
  await waitScene(page, "keyLocked", CARTON.jolt + 15_000);
  const modal = page.getByTestId("key-modal");
  await expect(modal).toHaveAttribute("data-state", "locked");
  await expect(page.getByTestId("key-input")).toBeDisabled();
  await expect(page.getByTestId("key-summon")).toHaveText("Summon the demon");
  await expect(page.getByTestId("key-submit")).toHaveCount(0);
  return modal;
}

/**
 * Dread, from the locked key modal: "Summon the demon" -> scene `board`: the box slides back (carton stage
 * `back`) and the spirit board (`entry="spell"` with `liar`): the demon spells the word reversed first
 * (`data-phase=demon`, about 0.9 s a letter), then the board takes N letters (`data-phase=entry`, nothing entered).
 * With `keyboard`, Enter on the focused summon button.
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
  return waitBoard(page);
}

/** The spell board on the table (after Summon or Try again): empty, ready for letters, no key modal. */
export async function waitBoard(page: Page) {
  await waitScene(page, "board", 10_000);
  await expect(page.getByTestId("key-modal")).toHaveCount(0);
  await waitStage(page, "back", 5_000);
  const board = page.getByTestId("spirit-board");
  await expect(board).toBeVisible();
  await expect(board).toHaveAttribute("data-phase", "entry");
  await expect(board).toHaveAttribute("data-entered", "");
  await expect(board).toHaveAttribute("data-progress", "0");
  await expect(page.getByTestId("skip"), "no Skip in Dread (board)").toHaveCount(0);
  return board;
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
 * Spell `value` on the board (exactly N letters). `type` (default) types into the
 * hidden `spirit-type` input in one go (a planchette left resting on a letter would select it again after a
 * while); `tap` activates the letter buttons. With `keyboard`, Tab reaches the input. Waits until the board
 * has all N letters, or has already moved on (the right word: `boxFront`, `keyOpen`; a wrong one: `backHead`,
 * `hand`, `aftermath`).
 */
export async function spellOnBoard(page: Page, value: string, opts: { how?: "type" | "tap"; keyboard?: boolean } = {}) {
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
    .toMatch(new RegExp(`^(${v}|scene:(boxFront|keyOpen|backHead|boardCalm|hand|aftermath))$`));
}

/**
 * Dread: the unlocked key modal (scene `keyOpen`, after the box came back to the front). Types `value` into
 * `key-input` and submits once. With `keyboard`, the input must already have focus and Enter submits;
 * otherwise `key-submit` is clicked.
 */
export async function enterKey(page: Page, value: string, opts: { keyboard?: boolean } = {}) {
  await waitScene(page, "keyOpen", CARTON.front + 10_000);
  await expect(page.getByTestId("key-modal")).toHaveAttribute("data-state", "unlocked");
  const input = page.getByTestId("key-input");
  await expect(input).toBeEnabled();
  await expect(page.getByTestId("key-summon")).toHaveCount(0);
  await expect(page.getByTestId("key-submit")).toHaveText("Open the box");
  await expect(page.getByTestId("skip"), "no Skip in Dread (unlocked key)").toHaveCount(0);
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

/**
 * The whole Dread flow from wherever it stands (scene `jolt` or `keyLocked` after `openCard`, or `board`
 * after Try again) to the Hand_Scare:
 *   right      `board` letters (default: the word), the word as the key -> `lettered` -> `letterDrop` ->
 *              `head` -> hand `tooEasy`
 *   wrong-key  `board` letters (default: the word), a wrong key -> `head` -> hand `wrong`
 *   wrong-board  a wrong word on the board (default: `wrongKey(word)`) -> `backHead` (the far box, the board
 *              dimmed and inert, no key modal) -> hand `wrong`
 * Asserts there is no Skip control on the way. Returns the hand.
 */
export async function passDread(
  page: Page,
  opts: { word: string; answer: DreadAnswer; keyboard?: boolean; how?: "type" | "tap"; board?: string; key?: string },
) {
  const word = normWord(opts.word);
  await waitScene(page, /^(jolt|keyLocked|board)$/, 30_000);
  if ((await scene(page)) !== "board") {
    await waitScene(page, "keyLocked", CARTON.jolt + 15_000);
    await expect(page.getByTestId("skip"), "no Skip in Dread (key modal)").toHaveCount(0);
    await summonDemon(page, { keyboard: opts.keyboard });
  } else {
    await waitBoard(page);
  }
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
  if (opts.answer === "wrong-board") {
    await spellOnBoard(page, opts.board ?? wrongKey(word), { how: opts.how, keyboard: opts.keyboard });
    await waitFarHead(page);
    return { hand: await waitHand(page, "wrong") };
  }
  await spellOnBoard(page, opts.board ?? word, { how: opts.how, keyboard: opts.keyboard });
  if (opts.answer === "wrong-key") {
    await enterKey(page, opts.key ?? wrongKey(word), { keyboard: opts.keyboard });
    await waitStage(page, "head", 10_000);
    await expect(page.getByTestId("skip"), "no Skip in Dread (head)").toHaveCount(0);
    return { hand: await waitHand(page, "wrong") };
  }
  await enterKey(page, opts.key ?? word, { keyboard: opts.keyboard });
  await waitScene(page, "lettered", 10_000);
  await waitStage(page, "lettered", 5_000);
  await expect(page.getByTestId("box-letter"), "the letter with the final message covers the box").toBeVisible();
  await waitStage(page, /^(head|burst)$/, CARTON.lettered + 10_000);
  return { hand: await waitHand(page, "tooEasy") };
}

/**
 * A wrong word on the board: scene `backHead`, the head rises from the far box (carton stage `backHead`,
 * `data-far`). The key modal never opens; the board stays in front, dimmed and inert. No Skip.
 */
export async function waitFarHead(page: Page) {
  await waitScene(page, /^(backHead|boardCalm|hand|aftermath)$/, 10_000);
  await expect(page.getByTestId("key-modal"), "a wrong word never opens the key modal").toHaveCount(0);
  if ((await scene(page)) === "backHead") {
    await expect(page.getByTestId("carton").first()).toHaveAttribute("data-far", "true");
    await expect(page.getByTestId("skip"), "no Skip in Dread (far head)").toHaveCount(0);
  }
}

/**
 * Wait for the Hand_Scare. It comes after the head's stare (CARTON.head), and for the right key after the
 * raised card and its drop as well.
 */
export async function waitHand(page: Page, kind: "wrong" | "tooEasy") {
  const hand = page.getByTestId("hand-scare");
  await expect(hand).toBeAttached({ timeout: CARTON.lettered + CARTON.letterDrop + CARTON.head + HAND_LOAD_MS + 15_000 });
  await expect(hand).toHaveAttribute("data-kind", kind);
  await expect(hand).toHaveAttribute("data-render", /^(3d|2d)$/);
  return hand;
}

/**
 * The Creator's jumpscare preview ("Preview the wrong answer") goes straight to the Hand_Scare after the
 * box's "Open the box".
 */
export async function startJumpscarePreview(page: Page) {
  await page.getByTestId("preview-jumpscare").click();
  const gate = page.getByTestId("open-box").first();
  const turn = page.getByTestId("box-card-turn").first();
  await expect(async () => {
    const now = await scene(page);
    if (now === "hand" || now === "aftermath") return;
    if (await gate.isVisible()) await gate.click({ timeout: 2_000 });
    else if (await turn.isVisible()) await turn.click({ timeout: 2_000 });
    await expect(page.getByTestId("player").first()).toHaveAttribute("data-scene", /^(head|hand|aftermath)$/, { timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

export function impactLineFor(kind: "wrong" | "tooEasy", name: string) {
  // The overlay drops a leading "the " so the line reads naturally ("Wrong, Kiroween judges.").
  const n = name.replace(/^the\s+/i, "");
  return kind === "wrong" ? `Wrong, ${n}.` : `Did you really think it would be that easy, ${n}?`;
}

/**
 * Wait for the ImpactOverlay message (after impact 1500 ms and black 450 ms). The 3D hand can take up to 3 s
 * to load before the 2D fallback, then 2.15 s to the slam, so the overlay gets a generous timeout.
 * Dread: `wrong` offers ONLY "Try again", `tooEasy` ONLY the "Prank someone else" link. Never a Skip.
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
    await expect(page.getByTestId("scare-onward")).toBeVisible();
    await expect(page.getByTestId("scare-onward")).toHaveText("Prank someone else");
    await expect(page.getByTestId("scare-onward")).toHaveAttribute("href", "/create?mood=dread");
    await expect(page.getByTestId("scare-read")).toHaveCount(0);
    await expect(page.getByTestId("scare-retry")).toHaveCount(0);
  }
  await expect(page.getByTestId("skip"), "no Skip on the scare message").toHaveCount(0);
  return overlay;
}

/**
 * After the right key's scare (`tooEasy`) the Dread card ends on the scare message with one link,
 * "Prank someone else" (team decision 2026-12-04: the final message was on the letter; no final card).
 * Checks the link (focused for keyboard users) without leaving the page.
 */
export async function readAfterScare(page: Page, opts: { keyboard?: boolean } = {}) {
  await waitScareMessage(page, "tooEasy");
  const onward = page.getByTestId("scare-onward");
  if (opts.keyboard) await expect(onward).toBeFocused();
}

/** After a wrong key's scare: "Try again" returns to a fresh, empty board (the box slides back again). */
export async function retryAfterScare(page: Page, opts: { keyboard?: boolean } = {}) {
  await waitScareMessage(page, "wrong");
  const retry = page.getByTestId("scare-retry");
  if (opts.keyboard) {
    await expect(retry).toBeFocused();
    await page.keyboard.press("Enter");
  } else {
    await retry.click();
  }
  await waitBoard(page);
  await expect(page.getByTestId("impact-overlay")).toHaveCount(0);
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
 * The Dread board and key never show how many tries are used or left.
 */
export async function showsLivesIndicator(page: Page): Promise<string | null> {
  const text = await page.getByTestId("player").first().innerText();
  const m = /\b\d+\s*(tries|try|lives|life|attempts?|chances?)\b|\b(tries|lives|attempts|chances)\s*(left|remaining)\b|[♥❤♡]/i.exec(text);
  return m ? m[0] : null;
}

/**
 * The closed carton as plain data: its attributes, its DOM markup and text, and the card text. Both moods must
 * give the same snapshot for one occasion (the closed box gives nothing away).
 */
export async function closedBoxSnapshot(page: Page) {
  const carton = page.getByTestId("carton");
  await expect(carton).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  await expect(page.getByTestId("box-card-turn")).toBeVisible();
  // Let the card fit its text.
  await page.waitForTimeout(400);
  return carton.evaluate((el) => ({
    attrs: Array.from(el.attributes)
      .map((a) => `${a.name}=${a.value}`)
      .sort(),
    html: el.innerHTML,
    text: (el as HTMLElement).innerText.replace(/\s+/g, " ").trim(),
    card: ((el.querySelector('[data-testid="box-card"]') as HTMLElement | null)?.innerText ?? "").replace(/\s+/g, " ").trim(),
  }));
}
