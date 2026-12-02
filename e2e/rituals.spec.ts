import { expect, test, type Page } from "@playwright/test";
import { RITUAL } from "../lib/config";
import { openSample, waitScene, type RitualKind } from "./helpers";

// Requirement 41: the Wish Ritual between the greeting and the ending, through the shared Player.
// Since the spirit board sprint, Dread cards have no ritual (they open on the spirit board, spirit.spec.ts).
// Every test uses the dev review page /dev/cards (`next dev` only; the e2e server runs `next dev`): a sample
// card for Mia from Alex built from the Template_Manifest, so nothing is published.

type Occasion = "christmas" | "halloween" | "congrats";

const OCCASIONS: Occasion[] = ["christmas", "halloween", "congrats"];
const RITUAL_OF: Record<Occasion, RitualKind> = { christmas: "unwrap", halloween: "knock", congrats: "popper" };
/** Template kind per occasion (35.4): Christmas and Halloween are animated cards, Congrats is a video pair. */
const KIND_OF: Record<Occasion, "card" | "video"> = { christmas: "card", halloween: "card", congrats: "video" };
const pressesFor = (kind: RitualKind) => (kind === "knock" ? RITUAL.knocks : 1);

interface Mark {
  v: string;
  t: number;
}
interface Seen {
  scene: Mark[];
  step: Mark[];
  hint: Mark[];
}

/**
 * Runs in the page before any script. Records every Player scene, ritual step and hint state with a page
 * timestamp, so short phases are never missed and timings are measured inside the page.
 */
function recordPlayer() {
  const seen = { scene: [], step: [], hint: [] } as Seen;
  (window as unknown as { __seen: Seen }).__seen = seen;
  const push = (list: Mark[], v: string | null | undefined) => {
    if (v && list[list.length - 1]?.v !== v) list.push({ v, t: performance.now() });
  };
  const scan = () => {
    push(seen.scene, document.querySelector('[data-testid="player"]')?.getAttribute("data-scene"));
    push(seen.step, document.querySelector('[data-testid="ritual"]')?.getAttribute("data-step"));
    push(seen.hint, document.querySelector('[data-testid="ritual-hint"]') ? "on" : "off");
  };
  new MutationObserver(scan).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-scene", "data-step"] });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(recordPlayer);
});

const readSeen = (page: Page) => page.evaluate(() => (window as unknown as { __seen: Seen }).__seen);
const values = (list: Mark[]) => list.map((m) => m.v);

/** Time of the first `v` at or after `after`. */
function at(list: Mark[], v: string, after = Number.NEGATIVE_INFINITY): number {
  const m = list.find((x) => x.v === v && x.t >= after);
  if (!m) throw new Error(`Never saw "${v}"; saw ${values(list).join(" -> ") || "nothing"}`);
  return m.t;
}

/** Click the main control as many times as the ritual needs, then confirm it left `wait`. */
async function press(page: Page, kind: RitualKind) {
  const action = page.getByTestId("ritual-action");
  for (let i = 0; i < pressesFor(kind); i++) await action.click();
  await expect(page.locator('[data-testid="ritual"][data-step="wait"]')).toHaveCount(0);
}

/**
 * Drag the main control along one axis. Mobile projects send touch pointer events (as in story.spec.ts),
 * desktop projects use the mouse. Leaves room on screen for a downward pull.
 */
async function dragAction(page: Page, axis: "x" | "y", distance: number, touch: boolean) {
  const action = page.getByTestId("ritual-action");
  await action.scrollIntoViewIfNeeded();
  let box = (await action.boundingBox())!;
  const view = page.viewportSize()!;
  const short = axis === "y" ? box.y + box.height / 2 + distance + 8 - view.height : 0;
  if (short > 0) {
    await page.evaluate((dy) => window.scrollBy(0, dy), short);
    box = (await action.boundingBox())!;
  }
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const dx = axis === "x" ? distance : 0;
  const dy = axis === "y" ? distance : 0;
  const steps = 12;
  if (touch) {
    const ev = { pointerType: "touch", pointerId: 11, isPrimary: true, bubbles: true, button: 0 };
    await action.dispatchEvent("pointerdown", { ...ev, clientX: x, clientY: y });
    for (let i = 1; i <= steps; i++) await action.dispatchEvent("pointermove", { ...ev, clientX: x + (dx * i) / steps, clientY: y + (dy * i) / steps });
    await action.dispatchEvent("pointerup", { ...ev, clientX: x + dx, clientY: y + dy });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps });
    await page.mouse.up();
  }
}

/** Running animations and transitions inside the ritual that move things (anything but opacity-like changes). */
async function movingAnimations(page: Page): Promise<string[]> {
  return page.getByTestId("ritual").evaluate((root) => {
    const META = new Set(["offset", "computedOffset", "easing", "composite"]);
    const MOVES = /^(transform|translate|rotate|scale|left|top|right|bottom|inset|margin)/i;
    const found: string[] = [];
    for (const a of document.getAnimations()) {
      const effect = a.effect as KeyframeEffect | null;
      const target = effect?.target;
      if (!effect || !target || !root.contains(target) || a.playState !== "running") continue;
      const props = new Set<string>();
      if ("transitionProperty" in a) props.add((a as CSSTransition).transitionProperty);
      for (const frame of effect.getKeyframes()) for (const p of Object.keys(frame)) if (!META.has(p)) props.add(p);
      for (const p of props) if (MOVES.test(p)) found.push(`${target.getAttribute("class") ?? target.tagName}: ${p}`);
    }
    return found;
  });
}

for (const occasion of OCCASIONS) {
  const kind = RITUAL_OF[occasion];
  const video = KIND_OF[occasion] === "video";
  test(`${occasion}: the Wish ${kind} ritual ends warm; the Dread card skips the ritual for the spirit board (41.4, 45)`, async ({ page }) => {
    test.setTimeout(150_000);
    const ritual = page.getByTestId("ritual");
    const cta = page.getByTestId("prank-cta");

    // Wish: gesture -> reward for RITUAL.rewardMs -> final card.
    await openSample(page, occasion, "wish");
    await waitScene(page, "ritual");
    await expect(ritual).toHaveAttribute("data-ritual", kind);
    await expect(ritual).toHaveAttribute("data-step", "wait");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, "no horizontal scroll during the ritual").toBeLessThanOrEqual(0);
    await press(page, kind);
    await expect(page.getByTestId("ritual-again")).toHaveCount(0);
    await waitScene(page, "final", RITUAL.rewardMs + 10_000);
    await expect(cta).toHaveText("Make your own card");
    await expect(cta).toHaveAttribute("href", "/");
    await expect(page.getByTestId("final-card")).toHaveAttribute("data-mood", "wish");
    const w = await readSeen(page);
    expect(values(w.scene)).toEqual(["sealed", video ? "greeting" : "card", "ritual", "final"]);
    expect(values(w.step)).toEqual(["wait", "reward"]);
    expect(at(w.scene, "final") - at(w.step, "reward"), "the reward runs RITUAL.rewardMs").toBeGreaterThanOrEqual(RITUAL.rewardMs - 50);

    // Dread: no greeting clip and no ritual; the envelope refuses and the spirit board appears.
    await openSample(page, occasion, "dread");
    await waitScene(page, "board", 15_000);
    await expect(ritual).toHaveCount(0);
    const d = await readSeen(page);
    expect(values(d.scene)).not.toContain("ritual");
    expect(values(d.scene)).not.toContain("greeting");
    expect(values(d.step)).toEqual([]);
  });
}

test("keyboard only: the Wish knock control has focus and Enter and Space knock (41.13, 22.2)", async ({ page }) => {
  await page.goto("/dev/cards?occasion=halloween&mood=wish");
  // Open Letter takes focus once the page is hydrated.
  await expect(page.getByTestId("open-letter")).toBeFocused({ timeout: 60_000 });
  await page.keyboard.press("Enter");
  await waitScene(page, "ritual");
  const ritual = page.getByTestId("ritual");
  await expect(ritual).toHaveAttribute("data-ritual", "knock");
  const action = page.getByTestId("ritual-action");
  const status = ritual.getByRole("status");
  for (let n = 1; n <= RITUAL.knocks; n++) {
    await expect(action).toBeFocused();
    await page.keyboard.press(n % 2 === 0 ? "Space" : "Enter");
    // Each knock is announced ("Knock 1 of 3.").
    if (n < RITUAL.knocks) await expect(status).toContainText(`${n} of ${RITUAL.knocks}`);
  }
  await expect(page.locator('[data-testid="ritual"][data-step="wait"]')).toHaveCount(0);
  await waitScene(page, "final", RITUAL.rewardMs + 10_000);
  await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");
});

for (const { occasion, kind, axis } of [
  { occasion: "christmas", kind: "unwrap", axis: "x" },
  { occasion: "congrats", kind: "popper", axis: "y" },
] as const) {
  test(`${kind}: a short drag springs back and a drag past the threshold completes it (41.8)`, async ({ page }, info) => {
    const touch = info.project.name.includes("mobile");
    await openSample(page, occasion, "wish");
    await waitScene(page, "ritual");
    const ritual = page.getByTestId("ritual");
    await expect(ritual).toHaveAttribute("data-ritual", kind);
    await dragAction(page, axis, Math.round(RITUAL.dragThresholdPx * 0.4), touch);
    // The spring-back runs about 0.4 s; nothing is counted.
    await page.waitForTimeout(600);
    await expect(ritual).toHaveAttribute("data-step", "wait");
    await dragAction(page, axis, RITUAL.dragThresholdPx + 50, touch);
    await expect(page.locator('[data-testid="ritual"][data-step="wait"]')).toHaveCount(0);
    await waitScene(page, "final", RITUAL.rewardMs + 10_000);
    expect(values((await readSeen(page)).step)).toEqual(["wait", "reward"]);
  });
}

test("while the Wish ritual waits, Mute and Skip stay usable, the hint appears after RITUAL.hintAfterMs, and Skip ends on the final card (41.10, 41.12)", async ({ page }) => {
  await openSample(page, "christmas", "wish");
  await waitScene(page, "ritual");
  const toggle = page.getByTestId("sound-toggle");
  const skip = page.getByTestId("skip");
  await expect(toggle).toBeVisible();
  await expect(skip).toBeVisible();
  // A trial click runs the actionability checks, including that nothing covers the control.
  await skip.click({ trial: true });
  const before = await toggle.getAttribute("aria-pressed");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
  await expect(page.getByTestId("ritual-hint")).toBeVisible({ timeout: RITUAL.hintAfterMs + 5_000 });
  const s = await readSeen(page);
  expect(at(s.hint, "on") - at(s.scene, "ritual"), "the hint waits RITUAL.hintAfterMs").toBeGreaterThanOrEqual(RITUAL.hintAfterMs - 50);
  await skip.click();
  await waitScene(page, "final", 3_000);
  await expect(page.getByTestId("ritual")).toHaveCount(0);
  await expect(page.getByTestId("prank-cta")).toHaveText("Make your own card");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the Wish ritual still completes, and nothing inside it moves (41.11)", async ({ page }) => {
    await openSample(page, "christmas", "wish");
    await waitScene(page, "ritual");
    expect(await movingAnimations(page), "at wait").toEqual([]);
    await press(page, "unwrap");
    expect(await movingAnimations(page), "at the reward").toEqual([]);
    await waitScene(page, "final", RITUAL.rewardMs + 10_000);
    expect(values((await readSeen(page)).step)).toEqual(["wait", "reward"]);
  });
});
