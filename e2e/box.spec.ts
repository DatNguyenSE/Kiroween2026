import { expect, test, type Page } from "@playwright/test";
import { BOX, SPIRIT } from "../lib/config";
import {
  apiPublish,
  closedBoxSnapshot,
  demonMs,
  enterKey,
  enterOnBoard,
  openCard,
  openSample,
  passDread,
  playingVideos,
  readAfterScare,
  retryAfterScare,
  reversed,
  showsLivesIndicator,
  summonDemon,
  tabTo,
  waitDemonDone,
  waitHand,
  waitKeyLocked,
  waitScareMessage,
  waitScene,
  wrongLetters,
} from "./helpers";

// The wooden box and the lying demon (rituals-contract.md, "Wooden box, wave 2"), through the shared Player.
// The closed box is identical in Wish and Dread. Wish: Open the box -> stage `opening` -> final. Dread: the
// box locks, the key modal is locked, "Summon the demon" brings the table spirit board, the demon spells the
// word REVERSED, then the recipient enters N letters. The right word unlocks the key; the right key opens
// the box and the hand comes anyway (only "Read the letter"). Any wrong answer brings the hand with only
// "Try again", which returns to the board where the demon spells again. No Skip anywhere in Dread.
// Dread tests use the dev review page /dev/cards (`next dev` only): Mia from Alex, so the word is ALEX.

type Occasion = "christmas" | "halloween" | "congrats";
const OCCASIONS: Occasion[] = ["christmas", "halloween", "congrats"];
const WORD = "ALEX";

const OPENING: Record<Occasion, string> = {
  christmas: "Merry Christmas, Mia! Something small for you.",
  halloween: "Happy Halloween, Mia! A treat for you.",
  congrats: "Congratulations, Mia! You earned this.",
};

interface Mark {
  v: string;
  t: number;
}
interface Seen {
  scene: Mark[];
  stage: Mark[];
  phase: Mark[];
  key: Mark[];
  hand: Mark[];
  /** Each run of the demon: the letters in the order they lit up. */
  demon: string[][];
  /** True if a Skip control was ever in the DOM on a Dread Player. */
  skipInDread: boolean;
}

/**
 * Runs in the page before any script: records Player scenes, wood box stages, board phases, key modal
 * states and hand phases with timestamps, the demon's letters as they light up, and any Skip in Dread.
 */
function recordBox() {
  const seen = { scene: [], stage: [], phase: [], key: [], hand: [], demon: [], skipInDread: false } as Seen;
  (window as unknown as { __box: Seen }).__box = seen;
  const push = (list: Mark[], v: string | null | undefined) => {
    if (v && list[list.length - 1]?.v !== v) list.push({ v, t: performance.now() });
  };
  const q = (id: string) => document.querySelector(`[data-testid="${id}"]`);
  let lit = 0;
  const scan = () => {
    const player = q("player");
    push(seen.scene, player?.getAttribute("data-scene"));
    push(seen.stage, q("wood-box")?.getAttribute("data-stage"));
    const phase = q("spirit-board")?.getAttribute("data-phase");
    if (phase === "demon" && seen.phase[seen.phase.length - 1]?.v !== "demon") {
      seen.demon.push([]);
      lit = 0;
    }
    push(seen.phase, phase);
    push(seen.key, q("key-modal")?.getAttribute("data-state"));
    push(seen.hand, q("hand-scare")?.getAttribute("data-phase"));
    if (phase === "demon") {
      const on = Array.from(document.querySelectorAll('[data-testid="spirit-demon"] .spirit-demon-ch[data-on]'));
      for (; lit < on.length; lit++) seen.demon[seen.demon.length - 1]?.push(on[lit].textContent ?? "");
    }
    if (player?.getAttribute("data-mood") === "dread" && q("skip")) seen.skipInDread = true;
  };
  new MutationObserver(scan).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-scene", "data-stage", "data-phase", "data-state", "data-on"],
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
  test(`${occasion}: the closed wooden box is identical in Wish and Dread, and the Wish box opens to the final card (49.3, 50)`, async ({ page }) => {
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

    const box = page.getByTestId("wood-box");
    await expect(box).toHaveAttribute("data-theme", occasion);
    const card = page.getByTestId("box-card");
    await expect(card).toContainText("For Mia");
    await expect(card).toContainText(OPENING[occasion]);
    await expect(card).toContainText("From Alex");
    await expect(box).not.toContainText(/scare|horror|warning|jumpscare|spirit board|secret word|demon|key/i);
    await expect(page.getByTestId("open-box")).toHaveText("Open the box");
    expect(await playingVideos(page)).toBe(0);
    expect(values((await readSeen(page)).scene)[0]).toBe("box");

    // Wish: the lid swings open, the surprise plays, then the final card.
    await openCard(page);
    await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);
    const seen = await readSeen(page);
    const stages = values(seen.stage);
    expect(stages, `stages: ${stages.join(" -> ")}`).toContain("opening");
    expect(stages).not.toContain("locked");
    const scenes = values(seen.scene);
    for (const s of ["locked", "keyLocked", "board", "keyOpen", "lettered", "hand"]) expect(scenes, `scenes: ${scenes.join(" -> ")}`).not.toContain(s);
    expect(at(seen.scene, "final") - at(seen.stage, "opening"), "the surprise runs BOX.wishSurpriseMs").toBeGreaterThanOrEqual(BOX.wishSurpriseMs - 100);
    expect(values(seen.key)).toEqual([]);
    await expect(page.getByTestId("final-card")).toHaveAttribute("data-mood", "wish");
    const cta = page.getByTestId("prank-cta");
    await expect(cta).toHaveText("Make your own card");
    await expect(cta).toHaveAttribute("href", "/");
    await expect(page.getByTestId("hand-scare")).toHaveCount(0);
    await expect(page.getByTestId("spirit-board")).toHaveCount(0);
  });
}

test("Dread: locked key, the demon lies, the trap and a wrong key scare with only Try again, the right key still scares with only Read the letter", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/dev/cards?occasion=congrats&mood=dread");
  await expect(page.getByTestId("wood-box")).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  const openingText = ((await page.locator('[data-testid="box-card"] .w3b-card-text').textContent()) ?? "").trim();
  expect(openingText.length).toBeGreaterThan(0);
  await openCard(page);

  // The box refuses, the key modal is locked: the key input cannot be used before the demon.
  await waitKeyLocked(page);
  await expect(page.getByTestId("key-modal")).toHaveAttribute("role", "dialog");
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
  const lockedSeen = await readSeen(page);
  expect(isSubsequence(["box", "locked", "keyLocked"], values(lockedSeen.scene)), `scenes: ${values(lockedSeen.scene).join(" -> ")}`).toBe(true);
  expect(values(lockedSeen.stage)).toContain("locked");
  expect(values(lockedSeen.stage)).not.toContain("opening");

  // Summon: the table board, the demon spells ALEX reversed while the entry is locked.
  const board = await summonDemon(page);
  await expect(board).toHaveAttribute("data-phase", "demon");
  await expect(board).toContainText("Don't trust the demon.");
  await expect(board).toContainText("The opposite of a lie is the truth.");
  // Typing during the demon does nothing.
  await page.getByTestId("spirit-type").focus();
  await page.keyboard.press("A");
  await expect(board).toHaveAttribute("data-entered", "");
  const lie = await waitDemonDone(page, WORD);
  expect(lie, "the demon's line is the word reversed").toBe(reversed(WORD));
  let seen = await readSeen(page);
  expect(seen.demon[0]?.join(""), "the demon lit the letters in reversed order").toBe(reversed(WORD));
  expect(at(seen.phase, "entry") - at(seen.phase, "demon"), "the demon takes about 900 ms per letter").toBeGreaterThanOrEqual(demonMs(WORD) - 1_500);
  expect(await showsLivesIndicator(page), "no visible lives indicator").toBeNull();
  await expect(page.getByTestId("skip")).toHaveCount(0);

  // The trap: the demon's reversed word is wrong. The hand, then only Try again.
  await enterOnBoard(page, reversed(WORD));
  await waitHand(page, "wrong");
  await waitScareMessage(page, "wrong", "Mia");

  // Try again: back to the board, and the demon spells again.
  await retryAfterScare(page);
  await waitDemonDone(page, WORD);
  seen = await readSeen(page);
  expect(seen.demon.length, "the demon spelled a second time").toBeGreaterThanOrEqual(2);
  expect(seen.demon[seen.demon.length - 1].join("")).toBe(reversed(WORD));

  // The right word on the board opens the unlocked key modal; a wrong key brings the hand.
  await enterOnBoard(page, WORD);
  await enterKey(page, wrongLetters(WORD, WORD.length).join(""));
  await waitHand(page, "wrong");
  await waitScareMessage(page, "wrong", "Mia");
  await retryAfterScare(page);

  // The right word and the right key: the lid opens with the card, and the hand comes anyway.
  await passDread(page, { word: WORD, answer: "right" });
  // The raised card showed the opening text before the hand (`lettered`, SPIRIT.tooEasyHoldMs).
  await expect(page.getByTestId("box-card")).toContainText(openingText);
  await waitScareMessage(page, "tooEasy", "Mia");
  seen = await readSeen(page);
  expect(values(seen.key)).toContain("unlocked");
  expect(isSubsequence(["board", "keyOpen", "lettered", "hand"], values(seen.scene)), `scenes: ${values(seen.scene).join(" -> ")}`).toBe(true);
  const letteredAt = at(seen.scene, "lettered");
  const handAfter = seen.hand.find((m) => m.t > letteredAt);
  expect(handAfter, "the hand comes after the raised card").toBeTruthy();
  expect(handAfter!.t - letteredAt, "the raised card holds SPIRIT.tooEasyHoldMs").toBeGreaterThanOrEqual(SPIRIT.tooEasyHoldMs - 150);
  await readAfterScare(page);
  await expect(page.getByTestId("final-card")).toHaveAttribute("data-mood", "dread");
  const cta = page.getByTestId("prank-cta");
  await expect(cta).toHaveText("Prank someone else");
  await expect(cta).toHaveAttribute("href", "/create?mood=dread");
  expect((await readSeen(page)).skipInDread, "no Skip anywhere in Dread").toBe(false);
});

test("keyboard only: the Wish box opens with Enter, and the Dread key, board, retry and key work by keyboard (22.2)", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/dev/cards?occasion=christmas&mood=wish");
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);
  await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");

  await page.goto("/dev/cards?occasion=christmas&mood=dread");
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  // The focus is trapped in the locked modal: Tab stays on the summon button.
  await waitKeyLocked(page);
  await expect(page.getByTestId("key-summon")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("key-summon")).toBeFocused();
  await passDread(page, { word: WORD, answer: "wrong-board", keyboard: true });
  await retryAfterScare(page, { keyboard: true });
  await passDread(page, { word: WORD, answer: "right", keyboard: true });
  await readAfterScare(page, { keyboard: true });
  await page.getByTestId("prank-cta").focus();
  await expect(page.getByTestId("prank-cta")).toBeFocused();
  expect((await readSeen(page)).skipInDread).toBe(false);
});

test("the letters can be tapped on the board after the demon (22.3)", async ({ page }) => {
  test.setTimeout(150_000);
  await openSample(page, "halloween", "dread");
  await passDread(page, { word: WORD, answer: "right", how: "tap" });
  await readAfterScare(page);
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
});

test("no horizontal scroll at 360 px on the closed box, the Wish opening, the key modal and the Dread board (22.1)", async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 360, height: 740 });
  for (const occasion of OCCASIONS) {
    await page.goto(`/dev/cards?occasion=${occasion}&mood=wish`);
    await expect(page.getByTestId("wood-box")).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
    await page.waitForTimeout(300);
    await noHorizontalScroll(page, `${occasion} closed box`);
    const open = (await page.getByTestId("open-box").boundingBox())!;
    expect(open.height, "Open the box is at least 44 px tall").toBeGreaterThanOrEqual(44);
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
  await noHorizontalScroll(page, "Dread board, demon");
  await waitDemonDone(page, WORD);
  await noHorizontalScroll(page, "Dread board, entry");
  await enterOnBoard(page, WORD);
  await waitScene(page, "keyOpen", 10_000);
  await noHorizontalScroll(page, "unlocked key modal");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the Wish box and the Dread box both complete with reduced motion (49, 51)", async ({ page }) => {
    test.setTimeout(180_000);
    await openSample(page, "halloween", "wish");
    await expect(page.getByTestId("wood-box")).toHaveClass(/\bis-reduced\b/);
    await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);
    await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");

    await openSample(page, "halloween", "dread");
    await expect(page.getByTestId("wood-box")).toHaveClass(/\bis-reduced\b/);
    await waitKeyLocked(page);
    const board = await summonDemon(page);
    await expect(board).toHaveClass(/\bspirit-reduced\b/);
    await passDread(page, { word: WORD, answer: "wrong-board" });
    await expect(page.getByTestId("impact-overlay")).toHaveClass(/\bimpact-reduced\b/, { timeout: 25_000 });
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
  await waitDemonDone(page, WORD);
  await enterOnBoard(page, WORD.slice(0, 2));
  await page.reload();
  await expect(page.getByTestId("wood-box")).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  await expect(page.getByTestId("key-modal")).toHaveCount(0);
  await openCard(page);
  await waitKeyLocked(page);
  await summonDemon(page);
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-phase", "demon");
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-progress", "0");
});

test("Tab reaches the board's letter input after the demon (22.2)", async ({ page }) => {
  test.skip(test.info().project.name === "webkit-mobile", "Emulated iPhones have no Tab key.");
  test.setTimeout(120_000);
  await openSample(page, "congrats", "dread");
  await summonDemon(page, { keyboard: true });
  await waitDemonDone(page, WORD);
  await page.locator("body").focus();
  await tabTo(page, "spirit-type");
  await expect(page.getByTestId("spirit-type")).toBeFocused();
});
