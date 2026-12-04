import { expect, test, type Page } from "@playwright/test";
import { BOX } from "../lib/config";
import {
  apiPublish,
  CARTON,
  closedBoxSnapshot,
  enterKey,
  gotoSample,
  OCCASIONS,
  openCard,
  openCardByKeyboard,
  turnCard,
  openSample,
  passDread,
  playingVideos,
  readAfterScare,
  retryAfterScare,
  showsLivesIndicator,
  spellOnBoard,
  summonDemon,
  tabTo,
  waitBoard,
  waitHand,
  waitKeyLocked,
  waitScareMessage,
  waitScene,
  waitStage,
  wrongKey,
  type Occasion,
} from "./helpers";

// The carton box (rituals-contract.md, "Carton box sprint"), through the shared Player. The closed carton is
// identical in Wish and Dread. Wish: Open the box -> the flaps fold open (stage `opening`) -> final. Dread:
// the box jolts and stays shut, the key modal is locked, "Summon the demon" sends the box to the back of the
// table and brings the spirit board, the recipient spells N letters. A wrong word: the far box opens right
// there, the head rises from it and stares over the dimmed board, the hand, only "Try again" (back to the
// board); the key modal never opens. The right word: the box comes back and the key modal unlocks. A wrong
// key: the head rises from the front box and stares, the hand, only "Try again". The right key: the card rises and drops, the head anyway, the hand, only "Read the letter", the
// final card. No Skip anywhere in Dread.
// Dread tests use the dev review page /dev/cards (`next dev` only): Mia from Alex, so the word is ALEX.

const WORD = "ALEX";

const OPENING: Record<Occasion, string> = {
  christmas: "Merry Christmas, Mia! Something small for you.",
  halloween: "Happy Halloween, Mia! A treat for you.",
};

interface Mark {
  v: string;
  t: number;
}
interface Seen {
  scene: Mark[];
  stage: Mark[];
  key: Mark[];
  hand: Mark[];
  /** True if a Skip control was ever in the DOM on a Dread Player. */
  skipInDread: boolean;
  /** True if a Hand_Scare was ever mounted while the Player was at scene `board`. */
  handOnBoard: boolean;
}

/**
 * Runs in the page before any script: records Player scenes, carton stages, key modal states and hand phases
 * with timestamps, any Skip in Dread, and any hand during the board.
 */
function recordBox() {
  const seen = { scene: [], stage: [], key: [], hand: [], skipInDread: false, handOnBoard: false } as Seen;
  (window as unknown as { __box: Seen }).__box = seen;
  const push = (list: Mark[], v: string | null | undefined) => {
    if (v && list[list.length - 1]?.v !== v) list.push({ v, t: performance.now() });
  };
  const q = (id: string) => document.querySelector(`[data-testid="${id}"]`);
  const scan = () => {
    const player = q("player");
    const sc = player?.getAttribute("data-scene");
    push(seen.scene, sc);
    push(seen.stage, q("carton")?.getAttribute("data-stage"));
    push(seen.key, q("key-modal")?.getAttribute("data-state"));
    push(seen.hand, q("hand-scare")?.getAttribute("data-phase"));
    if (player?.getAttribute("data-mood") === "dread" && q("skip")) seen.skipInDread = true;
    if (sc === "board" && q("hand-scare")) seen.handOnBoard = true;
  };
  new MutationObserver(scan).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-scene", "data-stage", "data-phase", "data-state"],
  });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(recordBox);
});

const readSeen = (page: Page) => page.evaluate(() => (window as unknown as { __box: Seen }).__box);
const values = (list: Mark[]) => list.map((m) => m.v);

function at(list: Mark[], v: string, from = 0): number {
  const m = list.slice(from).find((x) => x.v === v);
  if (!m) throw new Error(`Never saw "${v}"; saw ${values(list).join(" -> ") || "nothing"}`);
  return m.t;
}

function isSubsequence(needle: string[], hay: string[]): boolean {
  let i = 0;
  for (const v of hay) if (v === needle[i]) i++;
  return i === needle.length;
}

/** Publish a Wish and a Dread card of one occasion with the same words, for Mia from Alex. */
async function publishPair(page: Page, occasion: Occasion) {
  const words = { occasion, recipientName: "Mia", senderName: "Alex", openingText: OPENING[occasion], finalMessage: "Love you, Mia." };
  const wish = await apiPublish(page, { ...words, mood: "wish" });
  const dread = await apiPublish(page, { ...words, mood: "dread" });
  return { wish, dread };
}

async function noHorizontalScroll(page: Page, what: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `no horizontal scroll: ${what}`).toBeLessThanOrEqual(0);
}

for (const occasion of OCCASIONS) {
  test(`${occasion}: the closed carton is identical in Wish and Dread, and the Wish box opens to the final card`, async ({ page }) => {
    test.setTimeout(150_000);
    const { wish, dread } = await publishPair(page, occasion);

    await page.goto(dread);
    const dreadBox = await closedBoxSnapshot(page);
    const dreadTitle = await page.title();
    await expect(page.getByTestId("skip")).toHaveCount(0);

    await page.goto(wish);
    const wishBox = await closedBoxSnapshot(page);
    expect(wishBox, "the closed box gives nothing away").toEqual(dreadBox);
    expect(await page.title()).toBe(dreadTitle);

    const carton = page.getByTestId("carton");
    await expect(carton).toHaveAttribute("data-theme", occasion);
    const card = page.getByTestId("box-card");
    await expect(card).toContainText("For Mia");
    await expect(card).toContainText(OPENING[occasion]);
    await expect(card).toContainText("From Alex");
    await expect(carton).not.toContainText(/scare|horror|warning|jumpscare|spirit board|secret word|demon|key/i);
    await expect(page.getByTestId("box-card-turn")).toHaveAccessibleName("Pick up the card");
    expect(await playingVideos(page)).toBe(0);
    expect(values((await readSeen(page)).scene)[0]).toBe("box");

    // Wish: the flaps fold open, the surprise plays, then the final card.
    await openCard(page);
    await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);
    const seen = await readSeen(page);
    const stages = values(seen.stage);
    expect(stages, `stages: ${stages.join(" -> ")}`).toContain("opening");
    for (const s of ["jolt", "back", "head", "backHead", "lettered", "burst"]) expect(stages, `stages: ${stages.join(" -> ")}`).not.toContain(s);
    const scenes = values(seen.scene);
    for (const s of ["jolt", "keyLocked", "board", "keyOpen", "lettered", "head", "backHead", "hand"]) expect(scenes, `scenes: ${scenes.join(" -> ")}`).not.toContain(s);
    expect(at(seen.scene, "final") - at(seen.stage, "opening"), "the surprise runs BOX.wishSurpriseMs").toBeGreaterThanOrEqual(CARTON.opening - 100);
    expect(values(seen.key)).toEqual([]);
    await expect(page.getByTestId("final-card")).toHaveAttribute("data-mood", "wish");
    const cta = page.getByTestId("prank-cta");
    await expect(cta).toHaveText("Make your own card");
    await expect(cta).toHaveAttribute("href", "/");
    await expect(page.getByTestId("hand-scare")).toHaveCount(0);
    await expect(page.getByTestId("spirit-board")).toHaveCount(0);
  });
}

test("Dread: the box jolts and locks; a wrong word on the board opens the far box, the head stares, then the hand with only Try again", async ({ page }) => {
  test.setTimeout(180_000);
  await openSample(page, "halloween", "dread");

  // The box jolts and stays shut, the key modal is locked: the key input cannot be used before the board.
  await waitKeyLocked(page);
  await expect(page.getByTestId("key-modal")).toHaveAttribute("role", "dialog");
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
  let seen = await readSeen(page);
  expect(isSubsequence(["box", "keyLocked"], values(seen.scene)), `scenes: ${values(seen.scene).join(" -> ")}`).toBe(true);
  expect(values(seen.stage)).toContain("jolt");
  expect(values(seen.stage)).not.toContain("opening");

  // Summon: the box slides back, the board comes in front. A wrong word: the far box opens right there.
  await summonDemon(page);
  expect(await showsLivesIndicator(page), "no visible lives indicator").toBeNull();
  await spellOnBoard(page, wrongKey(WORD));
  await waitScene(page, "backHead", 10_000);
  await waitStage(page, "backHead", 5_000);
  const carton = page.getByTestId("carton");
  await expect(carton).toHaveAttribute("data-far", "true");
  // The board stays in front, dimmed and locked; the key modal never opens.
  await expect(page.getByTestId("spirit-board")).toBeVisible();
  await expect(page.locator(".cs-board")).toHaveClass(/\bis-locked\b/);
  expect(await page.locator(".cs-board").evaluate((el) => (el as HTMLElement).inert), "the board is inert").toBe(true);
  await expect(page.getByTestId("key-modal")).toHaveCount(0);
  await waitHand(page, "wrong");
  await waitScareMessage(page, "wrong", "Mia");
  seen = await readSeen(page);
  expect(isSubsequence(["board", "backHead", "hand", "aftermath"], values(seen.scene)), `scenes: ${values(seen.scene).join(" -> ")}`).toBe(true);
  for (const s of ["boxFront", "keyOpen", "lettered", "head"]) expect(values(seen.scene), `a wrong word never reaches ${s}`).not.toContain(s);
  expect(values(seen.key), "the key modal only opened locked").toEqual(["locked"]);
  expect(values(seen.stage), "the box never came to the front").not.toContain("front");
  const headStage = at(seen.stage, "backHead");
  const handFirst = seen.hand.find((m) => m.t > headStage);
  expect(handFirst, "the hand comes after the head").toBeTruthy();
  expect(handFirst!.t - headStage, "the head stares at least 2 s before the hand").toBeGreaterThanOrEqual(2_000);
  expect(seen.handOnBoard, "the board never scares").toBe(false);

  // Try again: back to an empty board; nothing on the way offers Skip or Read.
  await retryAfterScare(page);
  expect((await readSeen(page)).skipInDread, "no Skip anywhere in Dread").toBe(false);
});

test("Dread: the right word on the board brings the box to the front; a wrong key brings the front head and the hand with only Try again", async ({ page }) => {
  test.setTimeout(180_000);
  await openSample(page, "halloween", "dread");
  await summonDemon(page);
  await spellOnBoard(page, WORD);
  await waitScene(page, /^(boxFront|keyOpen)$/, 10_000);
  await waitStage(page, "front", 5_000);
  await expect(page.getByTestId("carton")).not.toHaveAttribute("data-far", /.*/);
  await enterKey(page, wrongKey(WORD));
  await waitStage(page, "head", 10_000);
  await waitHand(page, "wrong");
  await waitScareMessage(page, "wrong", "Mia");
  const seen = await readSeen(page);
  expect(isSubsequence(["board", "boxFront", "keyOpen", "head", "hand", "aftermath"], values(seen.scene)), `scenes: ${values(seen.scene).join(" -> ")}`).toBe(true);
  expect(values(seen.scene), "a wrong key never shows the raised card").not.toContain("lettered");
  expect(values(seen.scene), "a right word never opens the far box").not.toContain("backHead");
  const headStage = at(seen.stage, "head");
  const handFirst = seen.hand.find((m) => m.t > headStage);
  expect(handFirst, "the hand comes after the head").toBeTruthy();
  expect(handFirst!.t - headStage, "the head stares at least 2 s before the hand").toBeGreaterThanOrEqual(2_000);
  await retryAfterScare(page);
});

test("Dread: the right key raises the card, drops it, then the head and the hand anyway with only Read the letter", async ({ page }) => {
  test.setTimeout(180_000);
  await gotoSample(page, "christmas", "dread");
  const openingText = ((await page.locator('[data-testid="box-card"] .cs-card-text').textContent()) ?? "").trim();
  expect(openingText.length).toBeGreaterThan(0);
  await openCard(page);

  // The right word on the board, then the right key.
  await summonDemon(page);
  await spellOnBoard(page, WORD);
  await enterKey(page, WORD);
  // The flaps open and the card rises in front of the viewer with the opening text.
  await waitScene(page, "lettered", 10_000);
  await waitStage(page, "lettered", 5_000);
  await expect(page.getByTestId("carton")).toHaveAttribute("data-card", "raised");
  await expect(page.getByTestId("box-card")).toContainText(openingText);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);
  // It drops, the box shuts, then the head and the hand anyway.
  await waitStage(page, "letterDrop", CARTON.lettered + 10_000);
  await waitStage(page, /^(head|burst)$/, CARTON.letterDrop + 10_000);
  await waitHand(page, "tooEasy");
  await waitScareMessage(page, "tooEasy", "Mia");
  const seen = await readSeen(page);
  expect(values(seen.key)).toEqual(["locked", "unlocked"]);
  expect(
    isSubsequence(["box", "keyLocked", "board", "boxFront", "keyOpen", "lettered", "letterDrop", "head", "hand", "aftermath"], values(seen.scene)),
    `scenes: ${values(seen.scene).join(" -> ")}`,
  ).toBe(true);
  expect(isSubsequence(["closed", "jolt", "back", "front", "lettered", "letterDrop", "head"], values(seen.stage)), `stages: ${values(seen.stage).join(" -> ")}`).toBe(true);
  const letteredAt = at(seen.stage, "lettered");
  expect(at(seen.stage, "letterDrop") - letteredAt, "the raised card holds about 2 s").toBeGreaterThanOrEqual(CARTON.lettered - 150);
  const headStage = at(seen.stage, "head");
  const handAfter = seen.hand.find((m) => m.t > headStage);
  expect(handAfter, "the hand comes after the head").toBeTruthy();
  expect(handAfter!.t - headStage, "the head stares at least 2 s").toBeGreaterThanOrEqual(2_000);

  await readAfterScare(page);
  await expect(page.getByTestId("final-card")).toHaveAttribute("data-mood", "dread");
  const cta = page.getByTestId("prank-cta");
  await expect(cta).toHaveText("Prank someone else");
  await expect(cta).toHaveAttribute("href", "/create?mood=dread");
  expect((await readSeen(page)).skipInDread, "no Skip anywhere in Dread").toBe(false);
});

test("Dread: a wrong word, Try again, a wrong key, Try again, then the right key ends on the final card", async ({ page }) => {
  test.setTimeout(300_000);
  await openSample(page, "christmas", "dread");
  await passDread(page, { word: WORD, answer: "wrong-board" });
  await retryAfterScare(page);
  await passDread(page, { word: WORD, answer: "wrong-key" });
  await retryAfterScare(page);
  await passDread(page, { word: WORD, answer: "right" });
  await readAfterScare(page);
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
  const seen = await readSeen(page);
  expect(values(seen.scene).filter((s) => s === "board").length, "the board came three times").toBe(3);
  expect(seen.skipInDread).toBe(false);
});

test("Dread offers no Skip at any step (54.18)", async ({ page }) => {
  test.setTimeout(150_000);
  await gotoSample(page, "halloween", "dread");
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await openCard(page);
  await waitKeyLocked(page);
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await summonDemon(page);
  await spellOnBoard(page, wrongKey(WORD));
  await waitStage(page, "backHead", 10_000);
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await waitScareMessage(page, "wrong");
  await retryAfterScare(page);
  await spellOnBoard(page, WORD);
  await enterKey(page, wrongKey(WORD));
  await waitStage(page, "head", 10_000);
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await waitScareMessage(page, "wrong");
  await retryAfterScare(page);
  expect((await readSeen(page)).skipInDread).toBe(false);
});

test("keyboard only: the Wish box opens with Enter, and the Dread key, board, retry and key work by keyboard (22.2)", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/dev/cards?occasion=christmas&mood=wish");
  await openCardByKeyboard(page);
  await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);
  await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");

  await page.goto("/dev/cards?occasion=halloween&mood=dread");
  await openCardByKeyboard(page);
  // The focus is trapped in the locked modal: Tab stays on the summon button.
  await waitKeyLocked(page);
  await expect(page.getByTestId("key-summon")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("key-summon")).toBeFocused();
  await passDread(page, { word: WORD, answer: "wrong-board", keyboard: true });
  await retryAfterScare(page, { keyboard: true });
  await passDread(page, { word: WORD, answer: "wrong-key", keyboard: true });
  await retryAfterScare(page, { keyboard: true });
  await passDread(page, { word: WORD, answer: "right", keyboard: true });
  await readAfterScare(page, { keyboard: true });
  await page.getByTestId("prank-cta").focus();
  await expect(page.getByTestId("prank-cta")).toBeFocused();
  expect((await readSeen(page)).skipInDread).toBe(false);
});

test("the letters can be tapped on the board (22.3)", async ({ page }) => {
  test.setTimeout(150_000);
  await openSample(page, "halloween", "dread");
  await passDread(page, { word: WORD, answer: "right", how: "tap" });
  await readAfterScare(page);
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
});

test("Tab reaches the board's letter input (22.2)", async ({ page }) => {
  test.skip(test.info().project.name === "webkit-mobile", "Emulated iPhones have no Tab key.");
  test.setTimeout(120_000);
  await openSample(page, "christmas", "dread");
  await summonDemon(page, { keyboard: true });
  await page.locator("body").focus();
  await tabTo(page, "spirit-type");
  await expect(page.getByTestId("spirit-type")).toBeFocused();
});

test("no horizontal scroll at 360 px on the closed box, the Wish opening, the key modal, the board and both heads (22.1)", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 360, height: 740 });
  for (const occasion of OCCASIONS) {
    await gotoSample(page, occasion, "wish");
    await page.waitForTimeout(300);
    await noHorizontalScroll(page, `${occasion} closed box`);
    const turn = (await page.getByTestId("box-card-turn").boundingBox())!;
    expect(turn.height, "the card on the lid is at least 44 px tall").toBeGreaterThanOrEqual(44);
    // Held up and turned, the card stays on screen and "Open the gift" is at least 44 px tall.
    await turnCard(page);
    await page.waitForTimeout(700);
    await noHorizontalScroll(page, `${occasion} turned card`);
    const open = (await page.getByTestId("open-box").boundingBox())!;
    expect(open.height, "Open the gift is at least 44 px tall").toBeGreaterThanOrEqual(44);
    const card = (await page.getByTestId("box-card").boundingBox())!;
    expect(card.x, "the card stays on screen").toBeGreaterThanOrEqual(-1);
    expect(card.x + card.width).toBeLessThanOrEqual(361);
  }
  await openCard(page);
  await page.waitForTimeout(500);
  await noHorizontalScroll(page, "Wish opening");
  await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);

  await openSample(page, "christmas", "dread");
  await waitKeyLocked(page);
  await noHorizontalScroll(page, "locked key modal");
  const summon = (await page.getByTestId("key-summon").boundingBox())!;
  expect(summon.height).toBeGreaterThanOrEqual(44);
  await summonDemon(page);
  await page.waitForTimeout(800);
  await noHorizontalScroll(page, "Dread board");
  await spellOnBoard(page, WORD);
  await waitScene(page, "keyOpen", CARTON.front + 10_000);
  await noHorizontalScroll(page, "unlocked key modal");
  await enterKey(page, wrongKey(WORD));
  await waitStage(page, "head", 10_000);
  await page.waitForTimeout(600);
  await noHorizontalScroll(page, "head");
  await retryAfterScare(page);
  await spellOnBoard(page, wrongKey(WORD));
  await waitStage(page, "backHead", 10_000);
  await page.waitForTimeout(600);
  await noHorizontalScroll(page, "far head");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the Wish box and the Dread box both complete with reduced motion", async ({ page }) => {
    test.setTimeout(240_000);
    await openSample(page, "halloween", "wish");
    await expect(page.getByTestId("carton")).toHaveClass(/\bis-reduced\b/);
    await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);
    await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");

    await openSample(page, "halloween", "dread");
    await expect(page.getByTestId("carton")).toHaveClass(/\bis-reduced\b/);
    const board = await summonDemon(page);
    await expect(board).toHaveClass(/\bspirit-reduced\b/);
    await passDread(page, { word: WORD, answer: "wrong-board" });
    await expect(page.getByTestId("impact-overlay")).toHaveClass(/\bimpact-reduced\b/, { timeout: 25_000 });
    await retryAfterScare(page);
    await passDread(page, { word: WORD, answer: "wrong-key" });
    await retryAfterScare(page);
    await passDread(page, { word: WORD, answer: "right" });
    await readAfterScare(page);
    await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
  });
});

test("reopening a Dread card starts at a closed box and a locked key (8.8)", async ({ page }) => {
  test.setTimeout(120_000);
  const link = await apiPublish(page, { mood: "dread", occasion: "halloween", recipientName: "Mia", senderName: "Alex", openingText: OPENING.halloween });
  await page.goto(link);
  await openCard(page);
  await summonDemon(page);
  await spellOnBoard(page, WORD.slice(0, 2));
  await page.reload();
  await waitStage(page, "closed", 60_000);
  await expect(page.getByTestId("key-modal")).toHaveCount(0);
  await openCard(page);
  await summonDemon(page);
  await waitBoard(page);
});
