import { expect, test, type Page } from "@playwright/test";
import { SPIRIT } from "../lib/config";
import { spiritDefaults } from "../lib/cards/spirit";
import {
  enterOnBoard,
  impactLineFor,
  openCard,
  openSample,
  passDread,
  playingVideos,
  readAfterScare,
  retryAfterScare,
  reversed,
  showsLivesIndicator,
  summonDemon,
  waitDemonDone,
  waitHand,
  waitKeyLocked,
  waitScareMessage,
  waitScene,
} from "./helpers";

// Requirements 45 to 48 and 51, wooden box flow (rituals-contract.md, "Wooden box, wave 2"): the table spirit
// board after "Summon the demon", the demon's reversed word, the recipient's N letters and the Hand_Scare,
// through the shared Player. Most tests use the dev review page /dev/cards (`next dev` only): a sample card
// for Mia from Alex, so the default rule gives the word ALEX and the "sender" clue. The judges' letter
// (/demo) spells KIRO.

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

test("Summon the demon brings the table board with the clue and the hints; no clip, no lives, Mute stays, no Skip (45, 51.4)", async ({ page }) => {
  expect(SAMPLE.word).toBe("ALEX");
  await openSample(page, "christmas", "dread");
  const board = await summonDemon(page);
  await expect(board).toHaveAttribute("data-phase", "demon");
  await expect(board).toHaveAttribute("data-progress", "0");
  await expect(page.getByTestId("spirit-clue")).toHaveText(SAMPLE.clue);
  await expect(board).toContainText("Don't trust the demon.");
  await expect(board).toContainText("The opposite of a lie is the truth.");
  // Every letter is a real button.
  for (const ch of ["A", "M", "Z"]) await expect(page.getByTestId(`spirit-letter-${ch}`)).toHaveAccessibleName(`Letter ${ch}`);
  await expect(page.getByTestId("planchette")).toBeAttached();
  await expect(page.getByTestId("ritual")).toHaveCount(0);
  expect(await playingVideos(page)).toBe(0);
  expect(await showsLivesIndicator(page), "no visible lives indicator").toBeNull();
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
  await expect(page.getByTestId("skip")).toHaveCount(0);
  // The Clear control is locked while the demon spells.
  await expect(page.getByTestId("spirit-clear")).toBeDisabled();
});

test("the demon spells the word reversed, then the recipient enters N letters, and Clear and Backspace fix them (51.3)", async ({ page }) => {
  test.setTimeout(120_000);
  await openSample(page, "halloween", "dread");
  const board = await summonDemon(page);
  const lie = await waitDemonDone(page, SAMPLE.word);
  expect(lie).toBe(reversed(SAMPLE.word));
  // Two letters, then Clear empties the strip.
  await enterOnBoard(page, "XQ");
  await expect(page.getByTestId("spirit-clear")).toBeEnabled();
  await page.getByTestId("spirit-clear").click();
  await expect(board).toHaveAttribute("data-entered", "");
  await expect(board).toHaveAttribute("data-progress", "0");
  // One letter, then Backspace removes it.
  await enterOnBoard(page, "Q");
  await page.getByTestId("spirit-type").focus();
  await page.keyboard.press("Backspace");
  await expect(board).toHaveAttribute("data-entered", "");
  // Still the board: wrong letters are not judged one by one.
  await waitScene(page, "board", 1_000);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);
  // The whole word: the unlocked key.
  await enterOnBoard(page, SAMPLE.word);
  await waitScene(page, "keyOpen", 10_000);
  await expect(page.getByTestId("key-modal")).toHaveAttribute("data-state", "unlocked");
});

test("the demon's word is the trap: the silence, the hand, \"Wrong, Mia.\" with only Try again; Try again gives a fresh board", async ({ page }) => {
  test.setTimeout(150_000);
  await openSample(page, "congrats", "dread");
  const { hand } = await passDread(page, { word: SAMPLE.word, answer: "wrong-board" });
  await expect(hand).toBeAttached();
  const overlay = await waitScareMessage(page, "wrong", "Mia");
  await expect(overlay.getByRole("heading")).toHaveText("Wrong, Mia.");
  await expect(page.getByTestId("scare-retry")).toBeFocused();

  const first = await readSeen(page);
  expect(isSubsequence(["board", "hand"], values(first.scene)), `scenes: ${values(first.scene).join(" -> ")}`).toBe(true);
  expect(values(first.scene)).not.toContain("keyOpen");
  expect(values(first.hand)[0], "the hand starts by emerging from the box").toBe("emerge");
  // The 450 ms black phase can fall between two samples on a busy WebKit run, so only impact -> message is required.
  expect(isSubsequence(["impact", "message"], values(first.overlay)), `overlay: ${values(first.overlay).join(" -> ")}`).toBe(true);
  // The silence after the N-th letter comes before the hand (SPIRIT.silenceBeforeScareMs).
  const full = first.entered.find((m) => m.v === reversed(SAMPLE.word));
  expect(full, "the board took the demon's word").toBeTruthy();
  expect(first.hand[0].t - full!.t).toBeGreaterThanOrEqual(SPIRIT.silenceBeforeScareMs - 100);

  await retryAfterScare(page);
  await expect(page.getByTestId("spirit-clue")).toHaveText(SAMPLE.clue);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);

  // A wrong key ends the same way.
  await passDread(page, { word: SAMPLE.word, answer: "wrong-key" });
  await waitScareMessage(page, "wrong", "Mia");
  await retryAfterScare(page);

  // Then the right word and key; the final card.
  await passDread(page, { word: SAMPLE.word, answer: "right" });
  await readAfterScare(page);
  const cta = page.getByTestId("prank-cta");
  await expect(cta).toHaveText("Prank someone else");
  await expect(cta).toHaveAttribute("href", "/create?mood=dread");
  await expect(page.getByTestId("final-card")).toHaveAttribute("data-mood", "dread");
  await expect(page.getByTestId("final-card")).toContainText("With love, Alex");
});

test("the right word and key ALEX open the box, then the hand comes anyway with only Read the letter", async ({ page }) => {
  test.setTimeout(120_000);
  await openSample(page, "congrats", "dread");
  await passDread(page, { word: SAMPLE.word, answer: "right" });
  await waitScareMessage(page, "tooEasy", "Mia");
  await expect(page.getByTestId("impact-overlay").getByRole("heading")).toHaveText(impactLineFor("tooEasy", "Mia"));
  await expect(page.getByTestId("scare-read")).toBeFocused();
  const seen = await readSeen(page);
  expect(isSubsequence(["board", "keyOpen", "lettered", "hand"], values(seen.scene)), `scenes: ${values(seen.scene).join(" -> ")}`).toBe(true);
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

test("the judges' letter: the demon's ORIK says \"Wrong\" to the judges, and Try again returns to the board by keyboard", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/demo");
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  const { lie } = await passDread(page, { word: DEMO.word, answer: "wrong-board", keyboard: true });
  expect(lie).toBe("ORIK");
  await waitScareMessage(page, "wrong", DEMO.name);
  await retryAfterScare(page, { keyboard: true });
  await expect(page.getByTestId("spirit-clue")).toHaveText(DEMO.clue);
});

test("Mute works on the board; Mute is hidden during the hand and the impact, the message button leads on (48.2)", async ({ page }) => {
  test.setTimeout(120_000);
  await openSample(page, "christmas", "dread");
  await summonDemon(page);
  const toggle = page.getByTestId("sound-toggle");
  const before = await toggle.getAttribute("aria-pressed");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
  await passDread(page, { word: SAMPLE.word, answer: "wrong-board" });
  await expect(page.getByTestId("sound-toggle")).toBeHidden();
  await waitScareMessage(page, "wrong", "Mia");
  const seen = await readSeen(page);
  expect(seen.controlsDuringScare, "controls visible during the hand or the impact").toEqual([]);
  await retryAfterScare(page);
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the board, the hand and the overlay still complete with reduced motion (48)", async ({ page }) => {
    test.setTimeout(150_000);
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
  await openSample(page, "congrats", "dread");
  await summonDemon(page);
  await waitDemonDone(page, SAMPLE.word);
  // Let the board measure its space.
  await page.waitForTimeout(500);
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
  await passDread(page, { word: SPIRIT.fallbackWord, answer: "right" });
  await waitHand(page, "tooEasy");
  await waitScareMessage(page, "tooEasy", "Mia");
});
