import { expect, test } from "@playwright/test";
import { fillBasics, goToStep, openLetter, openAsRecipient, passRitual, publish, videoState, waitScene } from "./helpers";

// Scenario 1 (Req 27.3): the story scenario, a Congrats Dread card with the bundled clip pair.
// Recipient scene order: sealed -> greeting -> ritual (popper, fake-out, "Pull it again") -> jumpscare -> final.
test("story scenario (27.3): edit, drag, preview, publish, open elsewhere, pass the ritual, reopen fresh", async ({ page, browser }, info) => {
  test.setTimeout(150_000);
  await fillBasics(page, { recipient: "Jordan", occasion: "congrats", sender: "Riley" });
  await page.getByTestId("opening-text").fill("Congratulations, Jordan! You did it!");
  await page.getByTestId("final-text").fill("You did it, Jordan. Sorry for the scare. I am so proud of you.");

  // Drag the overlay down and to the left, then nudge with the keyboard.
  await goToStep(page, "style");
  await page.getByTestId("style-custom").click();
  const overlay = page.getByTestId("editor-overlay");
  await overlay.scrollIntoViewIfNeeded();
  const stage = await page.getByTestId("editor-stage").boundingBox();
  const box = (await overlay.boundingBox())!;
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  const targetY = stage!.y + stage!.height * 0.62;
  if (info.project.name.includes("mobile")) {
    // Touch drag through pointer events.
    const ev = { pointerType: "touch", pointerId: 7, isPrimary: true, bubbles: true };
    await overlay.dispatchEvent("pointerdown", { ...ev, clientX: startX, clientY: startY });
    for (let i = 1; i <= 8; i++) await overlay.dispatchEvent("pointermove", { ...ev, clientX: startX - i * 3, clientY: startY + ((targetY - startY) * i) / 8 });
    await overlay.dispatchEvent("pointerup", { ...ev, clientX: startX - 24, clientY: targetY });
  } else {
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX - 20, targetY, { steps: 8 });
    await page.mouse.up();
  }
  const moved = (await overlay.boundingBox())!;
  expect(moved.y).toBeGreaterThan(box.y + 100);
  await overlay.focus();
  await page.keyboard.press("ArrowUp");
  const nudged = (await overlay.boundingBox())!;
  expect(nudged.y).toBeLessThan(moved.y);
  const stageNow = (await page.getByTestId("editor-stage").boundingBox())!;
  const relY = (nudged.y + nudged.height / 2 - stageNow.y) / stageNow.height;

  // Jumpscare preview: private, same player, starts at the cut and skips the ritual.
  let emailCalls = 0;
  page.on("request", (r) => {
    if (r.url().includes("/email")) emailCalls++;
  });
  await goToStep(page, "seal");
  await page.getByTestId("preview-jumpscare").click();
  await page.getByTestId("open-letter").click();
  await waitScene(page, "jumpscare", 10_000);
  await expect(page.getByTestId("ritual")).toHaveCount(0);
  await waitScene(page, "final", 20_000);
  await page.getByTestId("close-preview").click();
  expect(emailCalls).toBe(0);

  const link = await publish(page);
  expect(link).toMatch(/\/c\/[A-Za-z0-9_-]{22}$/);
  expect(link).not.toMatch(/jordan|riley/i);

  // Recipient in a separate browser session.
  const { ctx, r } = await openAsRecipient(browser, page, link);
  await expect(r).toHaveTitle(/sealed letter/i);
  await expect(r.getByTestId("sealed-letter")).toContainText("For Jordan");
  await expect(r.getByTestId("sealed-letter")).not.toContainText(/scare|horror|warning/i);
  expect((await videoState(r, "greeting-video")).paused).toBe(true);
  await openLetter(r);
  await waitScene(r, "greeting", 5_000);
  const text = r.getByTestId("overlay-text");
  await expect(text).toHaveText("Congratulations, Jordan! You did it!");
  // The Dread greeting wears the Wish overlay style, so nothing gives the mood away before the ritual (32.4, 41.3).
  await expect(text).toHaveCSS("font-family", /Playfair Display/);
  // Placement survives a different stage size (relative to the frame). Measure after the Card_Fly_In settles.
  await r.getByTestId("stage").evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const rStage = (await r.getByTestId("stage").boundingBox())!;
  const tBox = (await text.boundingBox())!;
  expect(Math.abs((tBox.y + tBox.height / 2 - rStage.y) / rStage.height - relY)).toBeLessThan(0.04);
  expect(tBox.x).toBeGreaterThanOrEqual(rStage.x);
  expect(tBox.x + tBox.width).toBeLessThanOrEqual(rStage.x + rStage.width + 1);
  await r.screenshot({ path: `docs/evidence/screens/e2e-${info.project.name}-greeting.png` });

  // The greeting ends on the Congrats ritual; the scare starts inside the second press (41.5, 41.6).
  expect(await passRitual(r, { mood: "dread" })).toBe("popper");
  await waitScene(r, "jumpscare", 10_000);
  await waitScene(r, "final", 20_000);
  await expect(r.getByTestId("final-message")).toContainText("You did it, Jordan");
  await expect(r.getByTestId("final-card")).toContainText("With love, Riley");
  const cta = r.getByTestId("prank-cta");
  await expect(cta).toHaveText("Prank someone else");
  await expect(cta).toHaveAttribute("href", "/create?mood=dread");
  // Untimed: the final card stays.
  await r.waitForTimeout(3000);
  await waitScene(r, "final", 1000);
  await r.screenshot({ path: `docs/evidence/screens/e2e-${info.project.name}-final.png` });

  // Reopen: fresh sealed letter, link not consumed.
  await r.reload();
  await expect(r.getByTestId("sealed-letter")).toBeVisible();
  await ctx.close();
});
