import { expect, test, type Page } from "@playwright/test";
import { BOX, SPIRIT } from "../lib/config";
import {
  apiPublish,
  boxLight,
  missLetters,
  openCard,
  openSample,
  passSpirit,
  playingVideos,
  readAfterScare,
  retryAfterScare,
  showsLivesIndicator,
  waitHand,
  waitLight,
  waitScareMessage,
  waitScene,
} from "./helpers";

// Requirements 49 to 51: every card arrives as a gift box with a card on top, through the shared Player.
// The closed box is identical in Wish and Dread. Wish: Open the box lifts the lid (stage `opening`), the
// occasion surprise plays for BOX.wishSurpriseMs, then the final card. Dread: the lid locks (stage
// `locked`), the spirit board appears in the lid (scene `board`), every wrong letter darkens the light
// (`--box-light` = BOX.missLight[n - 1]) and steps `data-misses`; the SPIRIT.lives-th miss brings the hand.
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
  /** Highest and lowest `--box-light` seen while the gift box was on screen. */
  light: { max: number; min: number };
}

/**
 * Runs in the page before any script: records Player scenes and gift box stages with timestamps, and
 * samples `--box-light` every frame (custom properties raise no mutation events).
 */
function recordBox() {
  const seen = { scene: [], stage: [], light: { max: Number.NEGATIVE_INFINITY, min: Number.POSITIVE_INFINITY } } as Seen;
  (window as unknown as { __box: Seen }).__box = seen;
  const push = (list: Mark[], v: string | null | undefined) => {
    if (v && list[list.length - 1]?.v !== v) list.push({ v, t: performance.now() });
  };
  const scan = () => {
    push(seen.scene, document.querySelector('[data-testid="player"]')?.getAttribute("data-scene"));
    push(seen.stage, document.querySelector('[data-testid="gift-box"]')?.getAttribute("data-stage"));
  };
  new MutationObserver(scan).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-scene", "data-stage"] });
  const sample = () => {
    const box = document.querySelector('[data-testid="gift-box"]');
    const root = document.querySelector('[data-testid="player"]');
    const raw = (root && getComputedStyle(root).getPropertyValue("--box-light").trim()) || (box && getComputedStyle(box).getPropertyValue("--box-light").trim()) || "";
    const v = box && raw !== "" ? Number(raw) : Number.NaN;
    if (!Number.isNaN(v)) {
      seen.light.max = Math.max(seen.light.max, v);
      seen.light.min = Math.min(seen.light.min, v);
    }
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(recordBox);
});

const readSeen = (page: Page) => page.evaluate(() => (window as unknown as { __box: Seen }).__box);
const values = (list: Mark[]) => list.map((m) => m.v);

function at(list: Mark[], v: string): number {
  const m = list.find((x) => x.v === v);
  if (!m) throw new Error(`Never saw "${v}"; saw ${values(list).join(" -> ") || "nothing"}`);
  return m.t;
}

/** The closed gift box's markup with inline styles, comments and whitespace normalized away. */
async function closedBoxMarkup(page: Page): Promise<string> {
  const box = page.getByTestId("gift-box");
  await expect(box).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  await expect(page.getByTestId("open-box")).toBeVisible();
  // Let the box measure its stage.
  await page.waitForTimeout(300);
  const html = await box.evaluate((el) => el.outerHTML);
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s(style|data-orient)="[^"]*"/g, "")
    .replace(/>\s+</g, "><")
    .replace(/\s+/g, " ")
    .trim();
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
  test(`${occasion}: the closed box is identical in Wish and Dread, and the Wish box opens to the final card (49.3, 50)`, async ({ page }) => {
    test.setTimeout(150_000);
    const { wish, dread } = await publishPair(page, occasion);

    // Dread first: the closed box, then nothing else.
    await page.goto(dread);
    const dreadHtml = await closedBoxMarkup(page);
    const dreadTitle = await page.title();
    const dreadLight = await boxLight(page);

    await page.goto(wish);
    const wishHtml = await closedBoxMarkup(page);
    expect(wishHtml, "the closed box gives nothing away").toBe(dreadHtml);
    expect(await page.title()).toBe(dreadTitle);
    expect(await boxLight(page)).toBeCloseTo(dreadLight, 2);
    expect(await boxLight(page)).toBeCloseTo(BOX.startLight, 1);

    const box = page.getByTestId("gift-box");
    await expect(box).toHaveAttribute("data-theme", occasion);
    await expect(box).toHaveAttribute("data-misses", "0");
    const card = page.getByTestId("box-card");
    await expect(card).toContainText("For Mia");
    await expect(card).toContainText(OPENING[occasion]);
    await expect(card).toContainText("From Alex");
    await expect(box).not.toContainText(/scare|horror|warning|jumpscare|spirit board|secret word/i);
    await expect(page.getByTestId("open-box")).toHaveText("Open the box");
    expect(await playingVideos(page)).toBe(0);
    expect(values((await readSeen(page)).scene)[0]).toBe("box");

    // Wish: the lid lifts, the light rises, the surprise plays, then the final card.
    await openCard(page);
    await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);
    const seen = await readSeen(page);
    const stages = values(seen.stage);
    expect(stages.some((s) => s === "opening" || s === "open"), `stages: ${stages.join(" -> ")}`).toBe(true);
    expect(stages).not.toContain("locked");
    expect(stages).not.toContain("board");
    const scenes = values(seen.scene);
    for (const s of ["greeting", "ritual", "card", "board", "hand"]) expect(scenes, `scenes: ${scenes.join(" -> ")}`).not.toContain(s);
    const lifted = stages.includes("opening") ? "opening" : "open";
    expect(at(seen.scene, "final") - at(seen.stage, lifted), "the surprise runs BOX.wishSurpriseMs").toBeGreaterThanOrEqual(BOX.wishSurpriseMs - 100);
    expect(seen.light.max, "the light rises as the lid lifts").toBeGreaterThan(BOX.startLight + 0.1);
    await expect(page.getByTestId("final-card")).toHaveAttribute("data-mood", "wish");
    const cta = page.getByTestId("prank-cta");
    await expect(cta).toHaveText("Make your own card");
    await expect(cta).toHaveAttribute("href", "/");
    await expect(page.getByTestId("hand-scare")).toHaveCount(0);
    await expect(page.getByTestId("spirit-board")).toHaveCount(0);
  });
}

test("Dread: each wrong letter darkens the box and steps data-misses; the third brings the hand and \"Wrong, Mia.\"; Try again resets (51.4 to 51.8)", async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto("/dev/cards?occasion=congrats&mood=dread");
  await expect(page.getByTestId("gift-box")).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  const start = await boxLight(page);
  expect(start).toBeCloseTo(BOX.startLight, 1);
  await openCard(page);
  await waitScene(page, "board", 15_000);
  const board = page.getByTestId("spirit-board");
  const box = page.getByTestId("gift-box");
  await expect(board).toHaveAttribute("data-variant", "lid");
  await expect(board).toHaveAttribute("data-misses", "0");
  await expect(box).toHaveAttribute("data-misses", "0");
  expect(await showsLivesIndicator(page), "no visible lives indicator").toBeNull();
  expect((await readSeen(page)).stage.map((m) => m.v)).toContain("locked");

  // Miss 1: darker than at the start.
  await missLetters(page, { word: WORD, count: 1 });
  await waitLight(page, BOX.missLight[0], "the first miss darkens the box");
  expect(await boxLight(page)).toBeLessThan(start);
  await waitScene(page, "board", 1_000);

  // Miss 2: darker again, still the board.
  await missLetters(page, { word: WORD, count: 1 });
  await waitLight(page, BOX.missLight[1], "the second miss darkens the box again");
  await waitScene(page, "board", 1_000);
  await expect(page.getByTestId("hand-scare")).toHaveCount(0);
  expect(await showsLivesIndicator(page), "no visible lives indicator after two misses").toBeNull();

  // Miss 3: near black, then the hand.
  await missLetters(page, { word: WORD, count: 1 });
  await expect.poll(() => boxLight(page), { message: "the third miss goes near black", timeout: SPIRIT.silenceBeforeScareMs + 2_000 }).toBeLessThan(BOX.missLight[1]);
  await waitHand(page, "wrong");
  const overlay = await waitScareMessage(page, "wrong", "Mia");
  await expect(overlay.getByRole("heading")).toHaveText("Wrong, Mia.");

  // Try again: a fresh board with every life back, and the starting light.
  await retryAfterScare(page);
  await waitLight(page, BOX.startLight, "Try again restores the light");

  // One more miss, then the right word: the hand comes anyway (tooEasy), with only Read the letter.
  await missLetters(page, { word: WORD, count: 1 });
  await passSpirit(page, { answer: "right", word: WORD });
  await waitScene(page, "opened", 10_000);
  await waitHand(page, "tooEasy");
  await waitScareMessage(page, "tooEasy", "Mia");
  await expect(page.getByTestId("scare-retry")).toHaveCount(0);
  await readAfterScare(page, { kind: "tooEasy" });
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
  await expect(page.getByTestId("prank-cta")).toHaveAttribute("href", "/create?mood=dread");
});

test("keyboard only: the Wish box opens with Enter, and the Dread board fails, retries and passes by keyboard (22.2)", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/dev/cards?occasion=christmas&mood=wish");
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);
  await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");

  await page.goto("/dev/cards?occasion=christmas&mood=dread");
  await expect(page.getByTestId("open-box")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  await passSpirit(page, { answer: "wrong", word: WORD, keyboard: true });
  await waitHand(page, "wrong");
  await retryAfterScare(page, { keyboard: true });
  await passSpirit(page, { answer: "right", word: WORD, keyboard: true });
  await waitHand(page, "tooEasy");
  await readAfterScare(page, { kind: "tooEasy", keyboard: true });
  await page.getByTestId("prank-cta").focus();
  await expect(page.getByTestId("prank-cta")).toBeFocused();
});

test("no horizontal scroll at 360 px on the closed box, the Wish opening and the Dread board (22.1)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 360, height: 740 });
  for (const occasion of OCCASIONS) {
    await page.goto(`/dev/cards?occasion=${occasion}&mood=wish`);
    await expect(page.getByTestId("gift-box")).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
    await page.waitForTimeout(300);
    await noHorizontalScroll(page, `${occasion} closed box`);
    const open = (await page.getByTestId("open-box").boundingBox())!;
    expect(open.height, "Open the box is at least 44 px tall").toBeGreaterThanOrEqual(44);
  }
  await openCard(page);
  await page.waitForTimeout(500);
  await noHorizontalScroll(page, "Wish opening");
  await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);

  await openSample(page, "christmas", "dread");
  await waitScene(page, "board", 15_000);
  await page.waitForTimeout(800);
  await noHorizontalScroll(page, "Dread board");
  await missLetters(page, { word: WORD, count: 2 });
  await noHorizontalScroll(page, "Dread board after two misses");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the Wish box and the Dread box both complete with reduced motion (49, 51)", async ({ page }) => {
    test.setTimeout(150_000);
    await openSample(page, "halloween", "wish");
    await expect(page.getByTestId("gift-box")).toHaveClass(/\bis-reduced\b/);
    await waitScene(page, "final", BOX.wishSurpriseMs + 15_000);
    await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");

    await openSample(page, "halloween", "dread");
    await waitScene(page, "board", 15_000);
    await expect(page.getByTestId("gift-box")).toHaveClass(/\bis-reduced\b/);
    await expect(page.getByTestId("spirit-board")).toHaveClass(/\bspirit-reduced\b/);
    await passSpirit(page, { answer: "wrong", word: WORD });
    await waitHand(page, "wrong");
    await waitScareMessage(page, "wrong", "Mia");
    await readAfterScare(page);
    await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
  });
});

test("reopening a Dread card starts at a closed box with every life back (8.8, 51)", async ({ page }) => {
  test.setTimeout(120_000);
  const link = await apiPublish(page, { mood: "dread", occasion: "halloween", recipientName: "Mia", senderName: "Alex", openingText: OPENING.halloween });
  await page.goto(link);
  await openCard(page);
  await waitScene(page, "board", 15_000);
  await missLetters(page, { word: WORD, count: 2 });
  await page.reload();
  await expect(page.getByTestId("gift-box")).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  await expect(page.getByTestId("gift-box")).toHaveAttribute("data-misses", "0");
  expect(await boxLight(page)).toBeCloseTo(BOX.startLight, 1);
  await openCard(page);
  await waitScene(page, "board", 15_000);
  await expect(page.getByTestId("spirit-board")).toHaveAttribute("data-misses", "0");
});
