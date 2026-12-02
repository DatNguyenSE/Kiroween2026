import { expect, test } from "@playwright/test";
import { fillBasics, goToStep, openAsRecipient, openCard, playingVideos, publish, waitScene } from "./helpers";

// Requirements 31, 32 and 50: a Wish card has one clip slot in the Creator, no jumpscare, and its own onward
// action. The recipient gets the carton box: Open the box folds the flaps open (stage `opening`), shows the
// occasion surprise and ends on the final card (no greeting clip, no ritual, no key, no board).
test("a Wish card has no jumpscare from creator to final card", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await fillBasics(page, { recipient: "Mia", occasion: "halloween", sender: "Leo", mood: "wish" });
  await expect(page.getByTestId("creator")).toHaveAttribute("data-mood", "wish");
  await expect(page.getByTestId("final-text")).not.toHaveValue(/scare|fright/i);
  await goToStep(page, "clips");
  await expect(page.getByTestId("slot-greeting")).toBeVisible();
  await expect(page.getByTestId("slot-scare")).toHaveCount(0);
  await goToStep(page, "seal");
  await expect(page.getByTestId("preview-jumpscare")).toHaveCount(0);
  const link = await publish(page);

  const { ctx, r } = await openAsRecipient(browser, page, link);
  await expect(r.getByTestId("box-card")).toContainText("For Mia", { timeout: 60_000 });
  await expect(r.getByTestId("box-card")).toContainText("From Leo");
  await openCard(r);
  await expect(r.getByTestId("carton")).toHaveAttribute("data-stage", /^(opening|open)$/);
  await expect(r.getByTestId("key-modal")).toHaveCount(0);
  await waitScene(r, "final", 15_000);
  expect(await playingVideos(r)).toBe(0);
  await expect(r.getByTestId("scare-video")).toHaveCount(0);
  await expect(r.getByTestId("spirit-board")).toHaveCount(0);
  await expect(r.getByTestId("hand-scare")).toHaveCount(0);
  await expect(r.getByTestId("ritual")).toHaveCount(0);
  await expect(r.getByTestId("final-card")).toHaveAttribute("data-mood", "wish");
  const cta = r.getByTestId("prank-cta");
  await expect(cta).toHaveText("Make your own card");
  await expect(cta).toHaveAttribute("href", "/");
  await ctx.close();
});

test("the server refuses a Wish card that carries a jumpscare (31.6)", async ({ request }) => {
  const res = await request.post("/api/cards", {
    data: {
      publishRequestId: "wish-with-scare-0000000000",
      mood: "wish",
      recipientName: "Mia",
      occasion: "christmas",
      openingText: "Hi",
      finalMessage: "Hello",
      greeting: { kind: "template", templateId: "christmas-wish" },
      scare: { kind: "template", templateId: "christmas-dread" },
    },
  });
  expect(res.status()).toBe(400);
  const body = await res.json();
  expect(body.error.fields.scare).toMatch(/Wish card has no jumpscare/);
});
