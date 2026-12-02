import { expect, test } from "@playwright/test";
import { SPIRIT } from "../lib/config";
import { fillBasics, openAsRecipient, openCard, passDread, publish, readAfterScare, summonDemon } from "./helpers";

// Scenario 6 (Req 27.8): email through the LOCAL MOCK MAILBOX (no live provider credentials).
test("named email: subject names the sender and the link opens the card", async ({ page, browser }) => {
  const addr = `named-${Date.now()}@example.com`;
  await fillBasics(page, { recipient: "Robin", occasion: "congrats", sender: "Quinn" });
  await publish(page);
  await page.getByTestId("recipient-email").fill(addr);
  await page.getByTestId("send-email").click();
  await expect(page.getByTestId("email-result")).toContainText("No real email was sent");
  await page.goto("/dev/mailbox");
  await expect(page.getByTestId("mock-label")).toContainText("not real email");
  const item = page.getByTestId("mail-item").filter({ hasText: addr });
  await expect(item.getByTestId("mail-subject")).toHaveText("You have a surprise from Quinn");
  const text = await item.getByTestId("mail-text").textContent();
  const link = /(http\S+\/c\/[A-Za-z0-9_-]{22})/.exec(text ?? "")![1];
  const { ctx, r } = await openAsRecipient(browser, page, link);
  // The card on the gift box names the sender (49).
  await expect(r.getByTestId("box-card")).toContainText("For Robin", { timeout: 60_000 });
  await expect(r.getByTestId("box-card")).toContainText("From Quinn");
  await ctx.close();
});

test("anonymous email hides the sender everywhere and double submit sends once", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const addr = `anon-${Date.now()}@example.com`;
  await fillBasics(page, { recipient: "Robin", occasion: "custom", anonymous: true });
  const link = await publish(page);
  await page.getByTestId("recipient-email").fill(addr);
  await page.getByTestId("send-email").dblclick();
  await expect(page.getByTestId("email-result")).toBeVisible();
  await page.getByTestId("send-email").click();
  await expect(page.getByTestId("email-result")).toContainText(/already/);
  await page.goto("/dev/mailbox");
  const items = page.getByTestId("mail-item").filter({ hasText: addr });
  await expect(items).toHaveCount(1);
  await expect(items.getByTestId("mail-subject")).toHaveText("You have a mystery letter");
  const { ctx, r } = await openAsRecipient(browser, page, link);
  // An anonymous card never shows a sender on the gift box (19.4, 49).
  await expect(r.getByTestId("box-card")).toContainText("From someone who knows you", { timeout: 60_000 });
  await openCard(r);
  // An anonymous card never falls back to the sender name for the secret word (19.4, 45).
  await summonDemon(r);
  await expect(r.getByTestId("spirit-clue")).toHaveText(SPIRIT.clueDefault);
  // Dread has no Skip: the fallback word opens the key, the box and (after the hand) the final card.
  await passDread(r, { word: SPIRIT.fallbackWord, answer: "right" });
  await readAfterScare(r);
  await expect(r.getByTestId("final-card")).toContainText("Sealed by a secret friend");
  await ctx.close();
});

test("provider failure keeps the card and Copy Link available", async ({ page, browser }) => {
  await fillBasics(page, { recipient: "Ash", occasion: "congrats", sender: "Bo" });
  const link = await publish(page);
  await page.getByTestId("recipient-email").fill("nobody@fail.test");
  await page.getByTestId("send-email").click();
  await expect(page.getByTestId("email-result")).toContainText("could not be sent");
  await expect(page.getByTestId("email-result")).toContainText("Copy Link above still works");
  await expect(page.getByTestId("copy-link")).toBeEnabled();
  await expect(page.getByTestId("card-link")).toHaveValue(link);
  const { ctx, r } = await openAsRecipient(browser, page, link);
  await expect(r.getByTestId("wood-box")).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  await ctx.close();
});
