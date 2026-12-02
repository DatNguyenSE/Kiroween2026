import { expect, test, type Page } from "@playwright/test";
import { SPIRIT } from "../lib/config";
import { spiritDefaults } from "../lib/cards/spirit";
import {
  impactLineFor,
  missLetters,
  openCard,
  openSample,
  passSpirit,
  playingVideos,
  readAfterScare,
  retryAfterScare,
  showsLivesIndicator,
  waitHand,
  waitScareMessage,
  waitScene,
} from "./helpers";

// Requirements 45 to 48 and 51: the Dread spirit board in the gift box lid and the Hand_Scare, through the
// shared Player. Most tests use the dev review page /dev/cards (`next dev` only): a sample card for Mia
// from Alex, so the default rule gives the word ALEX and the "sender" clue. The judges' letter (/demo)
// spells KIRO. The board has SPIRIT.lives lives: only the last wrong letter brings the hand.

const SAMPLE = spiritDefaults("Alex", "", "");
const DEMO = { word: "KIRO", clue: "Spell the name of the spirit who helped build this.", name: "the Kiroween judges" };

interface Mark {
  v: string;
  t: number;
}
interface Seen {
  scene: Mark[];
  stage: Mark[];
  board: Mark[];
  hand: Mark[];
  overlay: Mark[];
  /** Skip or Mute visible while the hand or the overlay's impact or black phase was on screen. */
  controlsDuringScare: string[];
}

/**
 * Runs in the page before any script: records the Player scene, the gift box stage, the board state, the
 * hand phase and the overlay phase with page timestamps, so short phases (locked, impact, black) are never
 * missed, and notes any moment the Player controls are visible during the scare.
 */
function recordSpirit() {
  const seen = { scene: [], stage: [], board: [], hand: [], overlay: [], controlsDuringScare: [] } as Seen;
  (window as unknown as { __spirit: Seen }).__spirit = seen;
  const push = (list: Mark[], v: string | null | undefined) => {
    if (v && list[list.length - 1]?.v !== v) list.push({ v, t: performance.now() });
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
    push(seen.stage, document.querySelector('[data-testid="gift-box"]')?.getAttribute("data-stage"));
    push(seen.board, document.querySelector('[data-testid="spirit-board"]')?.getAttribute("data-state"));
    const hand = document.querySelector('[data-testid="hand-scare"]')?.getAttribute("data-phase");
    const overlay = document.querySelector('[data-testid="impact-overlay"]')?.getAttribute("data-phase");
    push(seen.hand, hand);
    push(seen.overlay, overlay);
    const scary = (hand && !overlay) || overlay === "impact" || overlay === "black";
    if (scary) for (const id of ["skip", "sound-toggle"]) if (visible(id) && !seen.controlsDuringScare.includes(id)) seen.controlsDuringScare.push(id);
  };
  new MutationObserver(scan).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-scene", "data-stage", "data-state", "data-phase"] });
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

function at(list: Mark[], v: string): number {
  const m = list.find((x) => x.v === v);
  if (!m) throw new Error(`Never saw "${v}"; saw ${values(list).join(" -> ") || "nothing"}`);
  return m.t;
}

test("the box locks, then the spirit board in the lid shows the clue; no clip plays, no lives shown, Mute and Skip stay (45, 51.4)", async ({ page }) => {
  expect(SAMPLE.word).toBe("ALEX");
  await openSample(page, "christmas", "dread");
  await waitScene(page, "board", 15_000);
  const board = page.getByTestId("spirit-board");
  await expect(board).toBeVisible();
  await expect(board).toHaveAttribute("data-variant", "lid");
  await expect(board).toHaveAttribute("data-progress", "0");
  await expect(board).toHaveAttribute("data-misses", "0");
  await expect(page.getByTestId("gift-box")).toHaveAttribute("data-stage", "board");
  await expect(page.getByTestId("spirit-clue")).toHaveText(SAMPLE.clue);
  await expect(board).toContainText("The box opens only when the spirits spell the word.");
  // Every letter is a real button.
  for (const ch of ["A", "M", "Z"]) await expect(page.getByTestId(`spirit-letter-${ch}`)).toHaveAccessibleName(`Letter ${ch}`);
  await expect(page.getByTestId("planchette")).toBeAttached();
  await expect(page.getByTestId("ritual")).toHaveCount(0);
  expect(await playingVideos(page)).toBe(0);
  expect(await showsLivesIndicator(page), "no visible lives indicator").toBeNull();
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
  await expect(page.getByTestId("skip")).toBeVisible();
  // Nothing covers Skip on the board.
  await page.getByTestId("skip").click({ trial: true });
  const seen = await readSeen(page);
  expect(values(seen.scene)[0]).toBe("box");
  expect(isSubsequence(["closed", "locked", "board"], values(seen.stage)), `stages: ${values(seen.stage).join(" -> ")}`).toBe(true);
  expect(values(seen.stage)).not.toContain("opening");
});

test("three wrong letters bring the hand, then \"Wrong, Mia.\" with both buttons; Try again gives a fresh board; Read the letter ends on the final card", async ({ page }) => {
  test.setTimeout(150_000);
  await openSample(page, "congrats", "dread");
  await passSpirit(page, { answer: "wrong", word: SAMPLE.word });
  const hand = await waitHand(page, "wrong");
  await expect(hand).toBeAttached();
  const overlay = await waitScareMessage(page, "wrong", "Mia");
  await expect(overlay.getByRole("heading")).toHaveText("Wrong, Mia.");
  await expect(page.getByTestId("scare-retry")).toHaveText("Try again");
  await expect(page.getByTestId("scare-read")).toHaveText("Read the letter");
  // The first button takes focus.
  await expect(page.getByTestId("scare-retry")).toBeFocused();

  const first = await readSeen(page);
  expect(isSubsequence(["board", "hand"], values(first.scene)), `scenes: ${values(first.scene).join(" -> ")}`).toBe(true);
  expect(values(first.board)).toContain("wrong");
  expect(values(first.hand)[0], "the hand starts by emerging from the box").toBe("emerge");
  // The 450 ms black phase can fall between two samples on a busy WebKit run, so only impact -> message is required.
  expect(isSubsequence(["impact", "message"], values(first.overlay)), `overlay: ${values(first.overlay).join(" -> ")}`).toBe(true);
  // The silence after the last wrong letter comes before the hand (SPIRIT.silenceBeforeScareMs).
  expect(at(first.hand, "emerge") - at(first.board, "wrong")).toBeGreaterThanOrEqual(SPIRIT.silenceBeforeScareMs - 100);

  await retryAfterScare(page);
  await expect(page.getByTestId("spirit-clue")).toHaveText(SAMPLE.clue);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);

  // The second scare (faster) ends the same way; this time read the letter.
  await passSpirit(page, { answer: "wrong", word: SAMPLE.word });
  await waitHand(page, "wrong");
  await waitScareMessage(page, "wrong", "Mia");
  await readAfterScare(page);
  const cta = page.getByTestId("prank-cta");
  await expect(cta).toHaveText("Prank someone else");
  await expect(cta).toHaveAttribute("href", "/create?mood=dread");
  await expect(page.getByTestId("final-card")).toHaveAttribute("data-mood", "dread");
  await expect(page.getByTestId("final-card")).toContainText("With love, Alex");
});

test("a wrong letter is rejected and keeps the letters already spelled; the hand waits for the last life (51.3, 51.5)", async ({ page }) => {
  test.setTimeout(120_000);
  await openSample(page, "halloween", "dread");
  await waitScene(page, "board", 15_000);
  const board = page.getByTestId("spirit-board");
  const input = page.getByTestId("spirit-type");
  await input.focus();
  // The first letter right, then straight on to a wrong one (a planchette left resting on a letter would
  // select it again after a while).
  await page.keyboard.press(SAMPLE.word[0]);
  await expect(board).toHaveAttribute("data-progress", "1");
  await missLetters(page, { word: SAMPLE.word, count: 1 });
  await expect(board).toHaveAttribute("data-progress", "1");
  await expect(page.getByTestId("spirit-spelled")).toContainText(SAMPLE.word[0]);
  await missLetters(page, { word: SAMPLE.word, count: 1 });
  await expect(board).toHaveAttribute("data-progress", "1");
  // Two misses: still the board, no hand.
  await waitScene(page, "board", 1_000);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);
  expect(await showsLivesIndicator(page), "no visible lives indicator after two misses").toBeNull();
  await missLetters(page, { word: SAMPLE.word, count: 1 });
  await waitHand(page, "wrong");
  await waitScareMessage(page, "wrong", "Mia");
  await readAfterScare(page);
});

test("the right word ALEX opens the box, then the hand comes anyway with only Read the letter", async ({ page }) => {
  test.setTimeout(120_000);
  await openSample(page, "congrats", "dread");
  await passSpirit(page, { answer: "right", word: SAMPLE.word });
  await waitScene(page, "opened", 10_000);
  await waitHand(page, "tooEasy");
  await waitScareMessage(page, "tooEasy", "Mia");
  await expect(page.getByTestId("impact-overlay").getByRole("heading")).toHaveText(impactLineFor("tooEasy", "Mia"));
  await expect(page.getByTestId("scare-retry")).toHaveCount(0);
  await expect(page.getByTestId("scare-read")).toBeFocused();
  const seen = await readSeen(page);
  expect(values(seen.board)).toContain("right");
  expect(isSubsequence(["board", "opened", "hand"], values(seen.scene)), `scenes: ${values(seen.scene).join(" -> ")}`).toBe(true);
  // The opened box holds for SPIRIT.tooEasyHoldMs before the hand.
  expect(at(seen.hand, "emerge") - at(seen.scene, "opened")).toBeGreaterThanOrEqual(SPIRIT.tooEasyHoldMs - 150);
  await readAfterScare(page, { kind: "tooEasy" });
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
});

test("the judges' letter with the keyboard only: KIRO opens the box, the scare, Read the letter (44, 22.2)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/demo");
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  await waitScene(page, "board", 15_000);
  await expect(page.getByTestId("spirit-clue")).toHaveText(DEMO.clue);
  await passSpirit(page, { answer: "right", word: DEMO.word, keyboard: true });
  await waitHand(page, "tooEasy");
  await waitScareMessage(page, "tooEasy", DEMO.name);
  await readAfterScare(page, { kind: "tooEasy", keyboard: true });
  await expect(page.getByTestId("final-card")).toContainText("With love, the Wish & Dread team");
});

test("the judges' letter: three wrong letters say \"Wrong\" to the judges, and Try again returns to the board by keyboard", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/demo");
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  await passSpirit(page, { answer: "wrong", word: DEMO.word, keyboard: true });
  await waitHand(page, "wrong");
  await waitScareMessage(page, "wrong", DEMO.name);
  await retryAfterScare(page, { keyboard: true });
  await expect(page.getByTestId("spirit-clue")).toHaveText(DEMO.clue);
});

test("Skip to Message on the board goes straight to the final card, with no scare", async ({ page }) => {
  await openSample(page, "halloween", "dread");
  await waitScene(page, "board", 15_000);
  await page.getByTestId("skip").click();
  await waitScene(page, "final", 3_000);
  await expect(page.getByTestId("spirit-board")).toHaveCount(0);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);
  await expect(page.getByTestId("impact-overlay")).toHaveCount(0);
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
  const seen = await readSeen(page);
  expect(values(seen.hand)).toEqual([]);
});

test("Mute works on the board; Mute and Skip are hidden during the hand and the impact, the message buttons lead on (48.2)", async ({ page }) => {
  test.setTimeout(120_000);
  await openSample(page, "christmas", "dread");
  await waitScene(page, "board", 15_000);
  const toggle = page.getByTestId("sound-toggle");
  const before = await toggle.getAttribute("aria-pressed");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
  await passSpirit(page, { answer: "wrong", word: SAMPLE.word });
  await waitHand(page, "wrong");
  await expect(page.getByTestId("skip")).toBeHidden();
  await expect(page.getByTestId("sound-toggle")).toBeHidden();
  await waitScareMessage(page, "wrong", "Mia");
  const seen = await readSeen(page);
  expect(seen.controlsDuringScare, "controls visible during the hand or the impact").toEqual([]);
  await readAfterScare(page);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the board, the hand and the overlay still complete with reduced motion (48)", async ({ page }) => {
    test.setTimeout(120_000);
    await openSample(page, "christmas", "dread");
    await waitScene(page, "board", 15_000);
    await expect(page.getByTestId("spirit-board")).toHaveClass(/\bspirit-reduced\b/);
    await passSpirit(page, { answer: "wrong", word: SAMPLE.word });
    await waitHand(page, "wrong");
    await expect(page.getByTestId("impact-overlay")).toHaveClass(/\bimpact-reduced\b/, { timeout: 25_000 });
    await waitScareMessage(page, "wrong", "Mia");
    await readAfterScare(page);
    await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
  });
});

test("no horizontal scroll at 360 px on the spirit board, and every letter is at least 44 px (22.1)", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openSample(page, "congrats", "dread");
  await waitScene(page, "board", 15_000);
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
  await waitScene(page, "board", 15_000);
  await expect(page.getByTestId("spirit-clue")).toHaveText(SPIRIT.clueDefault);
  await passSpirit(page, { answer: "right", word: SPIRIT.fallbackWord });
  await waitHand(page, "tooEasy");
  await waitScareMessage(page, "tooEasy", "Mia");
});
