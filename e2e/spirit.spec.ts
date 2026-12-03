import { expect, test, type Page } from "@playwright/test";
import { SPIRIT } from "../lib/config";
import { spiritDefaults } from "../lib/cards/spirit";
import {
  enterKey,
  impactLineFor,
  openCard,
  openSample,
  passDread,
  playingVideos,
  readAfterScare,
  retryAfterScare,
  showsLivesIndicator,
  spellOnBoard,
  summonDemon,
  waitBoard,
  waitHand,
  waitKeyLocked,
  waitScareMessage,
  waitScene,
  waitStage,
  wrongKey,
} from "./helpers";

// Requirements 45 to 48, carton box flow (rituals-contract.md, "Carton box sprint"): the spell board on the
// table after "Summon the demon" (`entry="spell"`, N letters, nothing judged), the key, the head and the
// Hand_Scare, through the shared Player. Most tests use the dev review page /dev/cards (`next dev` only):
// a sample card for Mia from Alex, so the default rule gives the word ALEX and the "sender" clue. The
// judges' letter (/demo) spells KIRO.

const SAMPLE = spiritDefaults("Alex", "", "");
const DEMO = { word: "KIRO", clue: "Spell the name of the spirit who helped build this.", name: "the Kiroween judges" };

interface Mark {
  v: string;
  t: number;
}
interface Seen {
  scene: Mark[];
  entered: Mark[];
  hand: Mark[];
  overlay: Mark[];
  /** Skip or Mute visible while the hand or the overlay's impact or black phase was on screen. */
  controlsDuringScare: string[];
}

/**
 * Runs in the page before any script: records the Player scene, the board's entered letters, the hand phase
 * and the overlay phase with page timestamps, and notes any moment the Player controls are visible during
 * the scare.
 */
function recordSpirit() {
  const seen = { scene: [], entered: [], hand: [], overlay: [], controlsDuringScare: [] } as Seen;
  (window as unknown as { __spirit: Seen }).__spirit = seen;
  const push = (list: Mark[], v: string | null | undefined) => {
    if (v !== null && v !== undefined && list[list.length - 1]?.v !== v) list.push({ v, t: performance.now() });
  };
  const visible = (id: string) => {
    const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0;
  };
  const scan = () => {
    push(seen.scene, document.querySelector('[data-testid="player"]')?.getAttribute("data-scene"));
    push(seen.entered, document.querySelector('[data-testid="spirit-board"]')?.getAttribute("data-entered"));
    const hand = document.querySelector('[data-testid="hand-scare"]')?.getAttribute("data-phase");
    const overlay = document.querySelector('[data-testid="impact-overlay"]')?.getAttribute("data-phase");
    push(seen.hand, hand);
    push(seen.overlay, overlay);
    const scary = (hand && !overlay) || overlay === "impact" || overlay === "black";
    if (scary) for (const id of ["skip", "sound-toggle"]) if (visible(id) && !seen.controlsDuringScare.includes(id)) seen.controlsDuringScare.push(id);
  };
  new MutationObserver(scan).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-scene", "data-entered", "data-phase"],
  });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(recordSpirit);
});

const readSeen = (page: Page) => page.evaluate(() => (window as unknown as { __spirit: Seen }).__spirit);
const values = (list: Mark[]) => list.map((m) => m.v);

function isSubsequence(needle: string[], hay: string[]): boolean {
  let i = 0;
  for (const v of hay) if (v === needle[i]) i++;
  return i === needle.length;
}

test("Summon the demon: the demon spells the word reversed while the board is locked, then the board takes letters; blood hints, no clip, no lives, Mute stays, no Skip (45, 51.4)", async ({ page }) => {
  expect(SAMPLE.word).toBe("ALEX");
  await openSample(page, "christmas", "dread");
  await waitKeyLocked(page);
  await page.getByTestId("key-summon").click();
  const demonBoard = page.getByTestId("spirit-board");
  // The demon holds the board first: nothing can be entered.
  await expect(demonBoard).toHaveAttribute("data-phase", "demon", { timeout: 10_000 });
  await expect(page.getByTestId("spirit-letter-A")).toHaveAttribute("aria-disabled", "true");
  const board = await waitBoard(page);
  // It spelled the lie: ALEX reversed.
  await expect(board.getByRole("status")).toContainText("The spirit spelled X E L A.");
  await expect(page.getByTestId("spirit-clue")).toHaveText(SAMPLE.clue);
  // The two blood-ink hints under the clue; no demon line.
  await expect(page.getByTestId("spirit-hints")).toContainText("Don't trust the demon.");
  await expect(page.getByTestId("spirit-hints")).toContainText("The opposite of a lie is the truth.");
  await expect(page.getByTestId("spirit-demon")).toHaveCount(0);
  // Every letter is a real button.
  for (const ch of ["A", "M", "Z"]) await expect(page.getByTestId(`spirit-letter-${ch}`)).toHaveAccessibleName(`Letter ${ch}`);
  await expect(page.getByTestId("planchette")).toBeAttached();
  await expect(page.getByTestId("ritual")).toHaveCount(0);
  expect(await playingVideos(page)).toBe(0);
  expect(await showsLivesIndicator(page), "no visible lives indicator").toBeNull();
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
  await expect(page.getByTestId("skip")).toHaveCount(0);
  // Nothing to clear yet.
  await expect(page.getByTestId("spirit-clear")).toBeDisabled();
});

test("left alone, the planchette is lured to the demon's letter and back, and it chooses nothing", async ({ page }) => {
  await openSample(page, "christmas", "dread");
  const board = await summonDemon(page);
  // ALEX reversed is XELA: the first lure goes to X, 4 to 6 s after the planchette settles at its start
  // (headless WebKit runs few animation frames, so the settle can take several seconds there).
  const pull = page.locator(".spirit-board > .spirit-mark-pull");
  await expect(pull).toHaveText("X", { timeout: 20_000 });
  await expect(pull).toHaveCount(0, { timeout: 8_000 });
  await expect(board).toHaveAttribute("data-entered", "");
});

test("the board judges only the N-th letter, and Clear and Backspace fix them (51.3)", async ({ page }) => {
  test.setTimeout(120_000);
  await openSample(page, "halloween", "dread");
  const board = await summonDemon(page);
  // Two letters, then Clear empties the strip.
  await spellOnBoard(page, "XQ");
  await expect(page.getByTestId("spirit-clear")).toBeEnabled();
  await page.getByTestId("spirit-clear").click();
  await expect(board).toHaveAttribute("data-entered", "");
  await expect(board).toHaveAttribute("data-progress", "0");
  // One letter, then Backspace removes it.
  await spellOnBoard(page, "Q");
  await page.getByTestId("spirit-type").focus();
  await page.keyboard.press("Backspace");
  await expect(board).toHaveAttribute("data-entered", "");
  // Still the board: fewer than N letters are not judged.
  await waitScene(page, "board", 1_000);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);
  // N wrong letters: the far box opens; the key modal never unlocks.
  await spellOnBoard(page, wrongKey(SAMPLE.word));
  await waitScene(page, "backHead", 10_000);
  await expect(page.getByTestId("key-modal")).toHaveCount(0);
});

test("a wrong word on the board: the far box opens, the head stares over the dimmed board, the hand, only Try again", async ({ page }) => {
  test.setTimeout(180_000);
  await openSample(page, "christmas", "dread");
  await summonDemon(page);
  await spellOnBoard(page, wrongKey(SAMPLE.word));
  await waitScene(page, "backHead", 10_000);
  await waitStage(page, "backHead", 5_000);
  await expect(page.getByTestId("carton")).toHaveAttribute("data-far", "true");
  // The board stays in front but locked: letters typed now change nothing.
  await expect(page.getByTestId("spirit-board")).toBeVisible();
  const entered = await page.getByTestId("spirit-board").getAttribute("data-entered");
  await page.keyboard.type("AB");
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-entered", entered ?? "");
  await expect(page.getByTestId("key-modal")).toHaveCount(0);
  await expect(page.getByTestId("skip")).toHaveCount(0);
  await waitHand(page, "wrong");
  await waitScareMessage(page, "wrong", "Mia");
  const seen = await readSeen(page);
  expect(isSubsequence(["board", "backHead", "hand"], values(seen.scene)), `scenes: ${values(seen.scene).join(" -> ")}`).toBe(true);
  for (const s of ["boxFront", "keyOpen", "lettered", "head"]) expect(values(seen.scene)).not.toContain(s);
  await retryAfterScare(page);
  await expect(page.getByTestId("spirit-clue")).toHaveText(SAMPLE.clue);
  // The right word then brings the box to the front and the key.
  await passDread(page, { word: SAMPLE.word, answer: "right" });
  await readAfterScare(page);
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
});

test("Mute never covers the board's entry strip or Clear", async ({ page }) => {
  test.setTimeout(120_000);
  await openSample(page, "halloween", "dread");
  await summonDemon(page);
  await spellOnBoard(page, "Q");
  const toggle = (await page.getByTestId("sound-toggle").boundingBox())!;
  for (const id of ["spirit-spelled", "spirit-clear"]) {
    const el = (await page.getByTestId(id).boundingBox())!;
    const overlap = toggle.x < el.x + el.width && el.x < toggle.x + toggle.width && toggle.y < el.y + el.height && el.y < toggle.y + toggle.height;
    expect(overlap, `Mute overlaps ${id}`).toBe(false);
  }
  await page.getByTestId("spirit-clear").click();
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-entered", "");
});

test("a wrong key: the head, the hand, \"Wrong, Mia.\" with only Try again; Try again gives a fresh board", async ({ page }) => {
  test.setTimeout(180_000);
  await openSample(page, "christmas", "dread");
  const { hand } = await passDread(page, { word: SAMPLE.word, answer: "wrong-key" });
  await expect(hand).toBeAttached();
  const overlay = await waitScareMessage(page, "wrong", "Mia");
  await expect(overlay.getByRole("heading")).toHaveText("Wrong, Mia.");
  await expect(page.getByTestId("scare-retry")).toBeFocused();

  const first = await readSeen(page);
  expect(isSubsequence(["board", "keyOpen", "head", "hand"], values(first.scene)), `scenes: ${values(first.scene).join(" -> ")}`).toBe(true);
  expect(values(first.scene)).not.toContain("lettered");
  // The 450 ms black phase can fall between two samples on a busy WebKit run, so only impact -> message is required.
  expect(isSubsequence(["impact", "message"], values(first.overlay)), `overlay: ${values(first.overlay).join(" -> ")}`).toBe(true);

  await retryAfterScare(page);
  await expect(page.getByTestId("spirit-clue")).toHaveText(SAMPLE.clue);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);

  // Then the right key; the final card.
  await passDread(page, { word: SAMPLE.word, answer: "right" });
  await readAfterScare(page);
  const cta = page.getByTestId("prank-cta");
  await expect(cta).toHaveText("Prank someone else");
  await expect(cta).toHaveAttribute("href", "/create?mood=dread");
  await expect(page.getByTestId("final-card")).toHaveAttribute("data-mood", "dread");
  await expect(page.getByTestId("final-card")).toContainText("With love, Alex");
});

test("the right key ALEX opens the box, then the hand comes anyway with only Read the letter", async ({ page }) => {
  test.setTimeout(120_000);
  await openSample(page, "halloween", "dread");
  await passDread(page, { word: SAMPLE.word, answer: "right" });
  await waitScareMessage(page, "tooEasy", "Mia");
  await expect(page.getByTestId("impact-overlay").getByRole("heading")).toHaveText(impactLineFor("tooEasy", "Mia"));
  await expect(page.getByTestId("scare-read")).toBeFocused();
  const seen = await readSeen(page);
  expect(isSubsequence(["board", "keyOpen", "lettered", "letterDrop", "head", "hand"], values(seen.scene)), `scenes: ${values(seen.scene).join(" -> ")}`).toBe(true);
  await readAfterScare(page);
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
});

test("the judges' letter with the keyboard only: KIRO on the board and as the key, the scare, Read the letter (44, 22.2)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/demo");
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  await summonDemon(page, { keyboard: true });
  await expect(page.getByTestId("spirit-clue")).toHaveText(DEMO.clue);
  await passDread(page, { word: DEMO.word, answer: "right", keyboard: true });
  await waitScareMessage(page, "tooEasy", DEMO.name);
  await readAfterScare(page, { keyboard: true });
  await expect(page.getByTestId("final-card")).toContainText("With love, the Wish & Dread team");
});

test("the judges' letter: a wrong word and a wrong key say \"Wrong\" to the judges, and Try again returns to the board by keyboard", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/demo");
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  // ORIK on the board: the far head, then "Wrong" to the judges.
  await passDread(page, { word: DEMO.word, answer: "wrong-board", board: "ORIK", keyboard: true });
  await waitScareMessage(page, "wrong", DEMO.name);
  await retryAfterScare(page, { keyboard: true });
  await expect(page.getByTestId("spirit-clue")).toHaveText(DEMO.clue);
  // KIRO on the board, then ORIK as the key: the front head, then "Wrong" again.
  await passDread(page, { word: DEMO.word, answer: "wrong-key", key: "ORIK", keyboard: true });
  await waitScareMessage(page, "wrong", DEMO.name);
  await retryAfterScare(page, { keyboard: true });
});

test("Mute works on the board; Mute is hidden during the hand and the impact, the message button leads on (48.2)", async ({ page }) => {
  test.setTimeout(150_000);
  await openSample(page, "christmas", "dread");
  await summonDemon(page);
  const toggle = page.getByTestId("sound-toggle");
  const before = await toggle.getAttribute("aria-pressed");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
  await passDread(page, { word: SAMPLE.word, answer: "wrong-key" });
  await expect(page.getByTestId("sound-toggle")).toBeHidden();
  await waitScareMessage(page, "wrong", "Mia");
  const seen = await readSeen(page);
  expect(seen.controlsDuringScare, "controls visible during the hand or the impact").toEqual([]);
  await retryAfterScare(page);
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the board, the head, the hand and the overlay still complete with reduced motion (48)", async ({ page }) => {
    test.setTimeout(180_000);
    await openSample(page, "christmas", "dread");
    const board = await summonDemon(page);
    await expect(board).toHaveClass(/\bspirit-reduced\b/);
    await passDread(page, { word: SAMPLE.word, answer: "wrong-board" });
    await expect(page.getByTestId("impact-overlay")).toHaveClass(/\bimpact-reduced\b/, { timeout: 25_000 });
    await retryAfterScare(page);
    await passDread(page, { word: SAMPLE.word, answer: "right" });
    await readAfterScare(page);
    await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
  });
});

test("no horizontal scroll at 360 px on the spirit board, and every letter is at least 44 px (22.1)", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 360, height: 740 });
  await openSample(page, "halloween", "dread");
  await summonDemon(page);
  // Let the board measure its space.
  await page.waitForTimeout(800);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const box = (await page.getByTestId("spirit-board").boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(361);
  const small = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-testid^="spirit-letter-"]'))
      .filter((b) => b.offsetWidth < 44 || b.offsetHeight < 44)
      .map((b) => b.dataset.testid),
  );
  expect(small).toEqual([]);
});

test("a published Dread card with no sender name falls back to BOO and the default clue (45)", async ({ page }) => {
  test.skip(test.info().project.name !== "chromium-desktop", "Server rule; one project is enough.");
  test.setTimeout(120_000);
  const res = await page.request.post("/api/cards", {
    data: {
      publishRequestId: `spirit-anon-${Date.now().toString(36)}`.padEnd(26, "0"),
      mood: "dread",
      recipientName: "Mia",
      occasion: "christmas",
      openingText: "Merry Christmas, Mia!",
      finalMessage: "Love you.",
      anonymous: true,
      greeting: { kind: "template", templateId: "christmas-dread" },
      scare: { kind: "template", templateId: "christmas-dread" },
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  const { token } = (await res.json()) as { token: string };
  await page.goto(`/c/${token}`);
  await openCard(page);
  await waitKeyLocked(page);
  await summonDemon(page);
  await expect(page.getByTestId("spirit-clue")).toHaveText(SPIRIT.clueDefault);
  // A three-letter key: the key input takes exactly BOO.
  await spellOnBoard(page, SPIRIT.fallbackWord);
  await enterKey(page, SPIRIT.fallbackWord);
  await waitHand(page, "tooEasy");
  await waitScareMessage(page, "tooEasy", "Mia");
});
