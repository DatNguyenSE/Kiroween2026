import { expect, test, type Page } from "@playwright/test";
import { RITUAL } from "../lib/config";
import { videoState, waitScene, type RitualKind } from "./helpers";

// Requirement 41: the Ritual between the greeting and the ending, through the shared Player.
// Every test uses the dev review page /dev/cards (`next dev` only; the e2e server runs `next dev`): a sample
// card for Mia from Alex built from the Template_Manifest, so nothing is published.

type Occasion = "christmas" | "halloween" | "congrats";
type Mood = "wish" | "dread";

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
  phase: Mark[];
  hint: Mark[];
  againAt: number | null;
}

/**
 * Runs in the page before any script. Records every Player scene, ritual step, animated card phase and hint
 * state with a page timestamp, plus the moment `ritual-again` is clicked, so short phases are never missed and
 * timings are measured inside the page instead of through test-runner round trips.
 */
function recordPlayer() {
  const seen = { scene: [], step: [], phase: [], hint: [], againAt: null } as Seen;
  (window as unknown as { __seen: Seen }).__seen = seen;
  const push = (list: Mark[], v: string | null | undefined) => {
    if (v && list[list.length - 1]?.v !== v) list.push({ v, t: performance.now() });
  };
  const scan = () => {
    push(seen.scene, document.querySelector('[data-testid="player"]')?.getAttribute("data-scene"));
    push(seen.step, document.querySelector('[data-testid="ritual"]')?.getAttribute("data-step"));
    push(seen.phase, document.querySelector('[data-testid="animated-card"]')?.getAttribute("data-phase"));
    push(seen.hint, document.querySelector('[data-testid="ritual-hint"]') ? "on" : "off");
  };
  new MutationObserver(scan).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-scene", "data-step", "data-phase"] });
  // Capture phase on the document runs before React's handler, so this is the moment of the gesture.
  document.addEventListener(
    "click",
    (e) => {
      if (e.target instanceof Element && e.target.closest('[data-testid="ritual-again"]')) seen.againAt = performance.now();
    },
    true,
  );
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

function isSubsequence(needle: string[], hay: string[]): boolean {
  let i = 0;
  for (const v of hay) if (v === needle[i]) i++;
  return i === needle.length;
}

/** Load a sample card and open the letter. A click before hydration does nothing, so press again until it opens. */
async function openCard(page: Page, occasion: Occasion, mood: Mood) {
  await page.goto(`/dev/cards?occasion=${occasion}&mood=${mood}`);
  const player = page.getByTestId("player").first();
  await expect(player).toHaveAttribute("data-mood", mood, { timeout: 60_000 });
  await expect(async () => {
    if ((await player.getAttribute("data-scene")) === "sealed") await page.getByTestId("open-letter").click({ timeout: 2_000 });
    await expect(player).not.toHaveAttribute("data-scene", "sealed", { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}

/** Click the main control as many times as the ritual needs, then confirm it left `wait`. */
async function press(page: Page, kind: RitualKind) {
  const action = page.getByTestId("ritual-action");
  for (let i = 0; i < pressesFor(kind); i++) await action.click();
  await expect(page.locator('[data-testid="ritual"][data-step="wait"]')).toHaveCount(0);
}

/**
 * The ritual's markup with volatile parts removed: inline styles (live drag variables, animation delays), the
 * hint (it appears on a timer), React-generated ids, and whitespace.
 */
async function ritualMarkup(page: Page): Promise<string> {
  const html = await page.getByTestId("ritual").evaluate((el) => {
    const copy = el.cloneNode(true) as Element;
    copy.querySelectorAll('[data-testid="ritual-hint"]').forEach((n) => n.remove());
    for (const n of [copy, ...Array.from(copy.querySelectorAll("*"))]) n.removeAttribute("style");
    return copy.outerHTML;
  });
  return html
    .replace(/«r[0-9a-z]+»|:r[0-9a-z]+:|_r_[0-9a-z]+_/g, "«id»")
    .replace(/>\s+</g, "><")
    .replace(/\s+/g, " ")
    .trim();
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
  test(`${occasion}: the ${kind} ritual looks the same in both moods; Wish ends warm, Dread fakes out, then scares${video ? " with the scare video playing at once" : ""} (41.3 to 41.6)`, async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const ritual = page.getByTestId("ritual");
    const cta = page.getByTestId("prank-cta");

    // Wish: gesture -> reward for RITUAL.rewardMs -> final card.
    await openCard(page, occasion, "wish");
    await waitScene(page, "ritual");
    await expect(ritual).toHaveAttribute("data-ritual", kind);
    await expect(ritual).toHaveAttribute("data-step", "wait");
    const wishMarkup = await ritualMarkup(page);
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

    // Dread: the same ritual screen; gesture -> fake-out for RITUAL.fakeoutMs -> second control -> scare -> final.
    await openCard(page, occasion, "dread");
    await waitScene(page, "ritual");
    await expect(ritual).toHaveAttribute("data-step", "wait");
    expect(await ritualMarkup(page), "the ritual reveals nothing about the mood before the first gesture (41.3)").toBe(wishMarkup);
    await press(page, kind);
    const again = page.getByTestId("ritual-again");
    await expect(again).toBeVisible({ timeout: RITUAL.fakeoutMs + 10_000 });
    await expect(again).toBeFocused();
    await again.click();
    if (video) {
      // The scare starts inside the second press (iOS user activation); it must be playing right away in every engine.
      await expect
        .poll(
          async () => {
            const v = await videoState(page, "scare-video");
            return !v.paused && v.time > 0;
          },
          { message: "the scare video plays right after the second control", timeout: 3_000, intervals: [50, 100, 200] },
        )
        .toBe(true);
    }
    await waitScene(page, "final", 30_000);
    await expect(cta).toHaveText("Prank someone else");
    await expect(cta).toHaveAttribute("href", "/create?mood=dread");
    await expect(page.getByTestId("final-card")).toHaveAttribute("data-mood", "dread");
    const d = await readSeen(page);
    expect(values(d.scene)).toEqual(["sealed", video ? "greeting" : "card", "ritual", video ? "jumpscare" : "card", "final"]);
    expect(values(d.step)).toEqual(["wait", "dud", "again"]);
    expect(at(d.step, "again") - at(d.step, "dud"), "the fake-out runs RITUAL.fakeoutMs").toBeGreaterThanOrEqual(RITUAL.fakeoutMs - 50);
    expect(d.againAt, "the second control was clicked").not.toBeNull();
    if (!video) {
      const after = d.phase.filter((m) => m.t >= d.againAt!).map((m) => m.v);
      expect(isSubsequence(["scare", "bleed", "burn", "dark"], after), `card phases after the second control: ${after.join(" -> ")}`).toBe(true);
      // The Card_Jumpscare lunges within 1.5 s of the gesture (plus slack for slow machines).
      expect(at(d.phase, "scare", d.againAt!) - d.againAt!).toBeLessThan(2_000);
    }
  });
}

test("keyboard only: the ritual control has focus, Enter and Space knock, and the second control takes focus (41.13, 22.2)", async ({ page }) => {
  await page.goto("/dev/cards?occasion=halloween&mood=dread");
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
  const again = page.getByTestId("ritual-again");
  await expect(again).toBeFocused({ timeout: RITUAL.fakeoutMs + 10_000 });
  await page.keyboard.press("Enter");
  await waitScene(page, /^(jumpscare|card)$/, 5_000);
  await expect(ritual).toHaveCount(0);
});

for (const { occasion, kind, axis } of [
  { occasion: "christmas", kind: "unwrap", axis: "x" },
  { occasion: "congrats", kind: "popper", axis: "y" },
] as const) {
  test(`${kind}: a short drag springs back and a drag past the threshold completes it (41.8)`, async ({ page }, info) => {
    const touch = info.project.name.includes("mobile");
    await openCard(page, occasion, "wish");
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

test("while the ritual waits, Mute and Skip stay usable, the hint appears after RITUAL.hintAfterMs, and Skip ends on the final card (41.10, 41.12)", async ({ page }) => {
  await openCard(page, "christmas", "dread");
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
  await expect(page.getByTestId("prank-cta")).toHaveText("Prank someone else");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the ritual still completes, and nothing inside it moves (41.11)", async ({ page }) => {
    await openCard(page, "christmas", "dread");
    await waitScene(page, "ritual");
    expect(await movingAnimations(page), "at wait").toEqual([]);
    await press(page, "unwrap");
    expect(await movingAnimations(page), "at the fake-out").toEqual([]);
    const again = page.getByTestId("ritual-again");
    await expect(again).toBeVisible({ timeout: RITUAL.fakeoutMs + 10_000 });
    expect(await movingAnimations(page), "at the second control").toEqual([]);
    await again.click();
    await waitScene(page, "final", 30_000);
    expect(values((await readSeen(page)).step)).toEqual(["wait", "dud", "again"]);
  });
});
