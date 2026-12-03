import { expect, test } from "@playwright/test";
import {
  enterKey,
  fillBasics,
  goToStep,
  openAsRecipient,
  openCard,
  passDread,
  playingVideos,
  publish,
  readAfterScare,
  retryAfterScare,
  spellOnBoard,
  startJumpscarePreview,
  summonDemon,
  waitHand,
  waitKeyLocked,
  waitScareMessage,
  waitScene,
  waitStage,
} from "./helpers";

// Scenario 1 (Req 27.3): the story scenario, a Christmas Dread card with a secret word and clue.
// Recipient flow (carton box): box (closed) -> Open the box -> jolt -> keyLocked -> Summon the demon -> board
// (a wrong word) -> backHead (the far box) -> hand -> only Try again -> board (MOON) -> boxFront -> keyOpen
// -> a wrong key -> head -> hand -> only Try again -> board -> MOON -> keyOpen -> MOON -> lettered -> letterDrop -> head -> hand (tooEasy) -> only Read the letter -> final.
test("story scenario (27.3): edit, drag, preview, publish, open elsewhere, fail and pass the spirit board, reopen fresh", async ({ page, browser }, info) => {
  test.setTimeout(240_000);
  await fillBasics(page, { recipient: "Jordan", occasion: "christmas", sender: "Riley", spiritWord: "moon", spiritClue: "What rises over the garden at night?" });
  await page.getByTestId("opening-text").fill("Merry Christmas, Jordan! You did it!");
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
  const targetY = stage!.y + stage!.height * 0.8;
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
  expect(moved.y).toBeGreaterThan(box.y + 60);
  await overlay.focus();
  await page.keyboard.press("ArrowUp");
  const nudged = (await overlay.boundingBox())!;
  expect(nudged.y).toBeLessThan(moved.y);

  // Jumpscare preview: private, same player, straight to the Hand_Scare, then the message and the final card.
  let emailCalls = 0;
  page.on("request", (r) => {
    if (r.url().includes("/email")) emailCalls++;
  });
  await goToStep(page, "seal");
  await startJumpscarePreview(page);
  await waitHand(page, "wrong");
  // A wrong answer offers only Try again.
  await waitScareMessage(page, "wrong");
  // The overlay covers the modal's own Close button, so the preview offers one inside it.
  await page.getByTestId("scare-close-preview").click();
  await expect(page.getByTestId("preview-modal")).toHaveCount(0);
  expect(emailCalls).toBe(0);

  const link = await publish(page);
  expect(link).toMatch(/\/c\/[A-Za-z0-9_-]{22}$/);
  // Nothing personal and no secret word in the link (15.2, 45).
  expect(link).not.toMatch(/jordan|riley|moon/i);

  // Recipient in a separate browser session: a closed carton with a twist-free card on top.
  const { ctx, r } = await openAsRecipient(browser, page, link);
  await expect(r).toHaveTitle(/Wish & Dread/);
  await expect(r).not.toHaveTitle(/moon|scare|horror|jumpscare/i);
  await expect(r.getByTestId("carton")).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  const card = r.getByTestId("box-card");
  await expect(card).toContainText("For Jordan");
  await expect(card).toContainText("Merry Christmas, Jordan! You did it!");
  await expect(card).toContainText("From Riley");
  await expect(r.getByTestId("carton")).not.toContainText(/scare|horror|warning|moon|rises over the garden|demon/i);
  await openCard(r);
  // The box jolts and asks for a key; Summon brings the board to the table with the Sender's clue.
  await waitKeyLocked(r);
  await summonDemon(r);
  await expect(r.getByTestId("spirit-clue")).toHaveText("What rises over the garden at night?");
  expect(await playingVideos(r)).toBe(0);
  await r.screenshot({ path: `docs/evidence/screens/e2e-${info.project.name}-board.png` });

  // A wrong word on the board: the far box opens, the head stares, the Hand_Scare, "Wrong, Jordan." and only
  // Try again. The key modal never opens on this path.
  await passDread(r, { word: "MOON", answer: "wrong-board" });
  await waitScareMessage(r, "wrong", "Jordan");
  await retryAfterScare(r);
  // MOON on the board, then a wrong key: the front head, the Hand_Scare, "Wrong, Jordan." and only Try again.
  await passDread(r, { word: "MOON", answer: "wrong-key" });
  await waitScareMessage(r, "wrong", "Jordan");
  await retryAfterScare(r);
  // The true word, then the key: the card rises with the opening text, drops, and the hand comes anyway.
  await spellOnBoard(r, "MOON");
  await enterKey(r, "MOON");
  await waitStage(r, "lettered", 10_000);
  await expect(r.getByTestId("box-card")).toContainText("Merry Christmas, Jordan! You did it!");
  await waitHand(r, "tooEasy");
  await waitScareMessage(r, "tooEasy", "Jordan");
  await readAfterScare(r);

  await expect(r.getByTestId("final-message")).toContainText("You did it, Jordan");
  await expect(r.getByTestId("final-card")).toContainText("With love, Riley");
  const cta = r.getByTestId("prank-cta");
  await expect(cta).toHaveText("Prank someone else");
  await expect(cta).toHaveAttribute("href", "/create?mood=dread");
  // Untimed: the final card stays.
  await r.waitForTimeout(3000);
  await waitScene(r, "final", 1000);
  await r.screenshot({ path: `docs/evidence/screens/e2e-${info.project.name}-final.png` });

  // Reopen: a fresh closed box, the link is not consumed, and the board starts empty (summonDemon checks it).
  await r.reload();
  await openCard(r);
  await summonDemon(r);
  await ctx.close();
});
