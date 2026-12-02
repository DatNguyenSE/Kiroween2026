import { expect, test } from "@playwright/test";
import { LIMITS, RITUAL } from "../lib/config";
import { apiPublish, apiPublishRaw, apiUpload, fillBasics, newRequestId, uploadSlot, uploadSlotInput, waitReady } from "./helpers";

/** fixtures/long-greeting.mp4 */
const LONG_GREETING_MS = 26_000;

// Scenario 3 (Req 27.5): the true timed duration above 30 s is rejected by the server.
// The server rules did not change in the carton sprint: a Dread card still counts its greeting, the
// fake-out (RITUAL.fakeoutMs) and the scare, even though Dread cards now play the carton and the board.
// The Christmas and Halloween Templates are Animated_Cards, which cannot be mixed with uploads (35.3), so the
// over-limit Dread card uses an uploaded greeting and an uploaded scare, through the uploader's API.

test("a 26 s greeting with the fake-out and an uploaded scare is rejected, and a forged duration is ignored (6.1 to 6.3)", async ({ page }) => {
  const greeting = await apiUpload(page, "greeting", "long-greeting.mp4");
  expect(greeting.status.status).toBe("safe");
  expect(Math.abs((greeting.status.durationMs ?? 0) - LONG_GREETING_MS)).toBeLessThan(200);
  // The 5 s WebM fixture as the scare: 26 + 1.5 + 5 s keeps the total well over 30 s.
  const scare = await apiUpload(page, "scare", "short-greeting.webm");
  expect(scare.status.status).toBe("safe");
  const scareMs = scare.status.durationMs ?? 0;
  const expectedMs = LONG_GREETING_MS + RITUAL.fakeoutMs + scareMs + LIMITS.transitionAddedMs;
  // Keep the case clearly over the limit (at least 1 s), whatever the scare fixture is.
  expect(expectedMs).toBeGreaterThanOrEqual(LIMITS.maxTimedDurationMs + 1000);

  const publishRequestId = newRequestId("too-long");
  const tooLong = {
    mood: "dread" as const,
    occasion: "halloween",
    recipientName: "Pat",
    greeting: uploadSlotInput(greeting),
    scare: uploadSlotInput(scare),
    publishRequestId,
    timedDurationMs: 1000,
  };
  const res = await apiPublishRaw(page, tooLong);
  expect(res.status()).toBe(400);
  const body = (await res.json()) as { error: { message: string } };
  expect(body.error.message).toMatch(/seconds over the 30-second limit/);
  const shown = Number(/run (\d+\.\d) seconds/.exec(body.error.message)?.[1]);
  expect(shown).toBeCloseTo(expectedMs / 1000, 0);
  // No card was created: the same publish request is refused again instead of returning a card.
  expect((await apiPublishRaw(page, tooLong)).status()).toBe(400);
  // The same upload fits a Wish card (greeting + RITUAL.rewardMs), so the formula, not the file, decided.
  if (LONG_GREETING_MS + RITUAL.rewardMs <= LIMITS.maxTimedDurationMs) {
    await apiPublish(page, { mood: "wish", occasion: "halloween", recipientName: "Pat", greeting: uploadSlotInput(greeting) });
  }
  // Forged request with an upload that does not exist: refused.
  const forged = await apiPublishRaw(page, {
    mood: "dread",
    occasion: "christmas",
    recipientName: "Pat",
    timedDurationMs: 1000,
    scare: { kind: "upload", mediaAssetId: "00000000-0000-0000-0000-000000000000", secret: "x" },
  });
  expect(forged.status()).toBe(400);
});

test("the Creator meter shows the Wish total from the shared formula (4.6, 6.4)", async ({ page }) => {
  const expectedMs = LONG_GREETING_MS + RITUAL.rewardMs;
  await fillBasics(page, { recipient: "Pat", occasion: "christmas", mood: "wish" });
  await uploadSlot(page, "greeting", "long-greeting.mp4");
  await waitReady(page, "greeting");
  const total = page.getByTestId("duration-total");
  await expect(total).toContainText(/\d+\.\d s \/ 30 s/);
  const shown = Number(/(\d+\.\d) s \/ 30 s/.exec((await total.textContent()) ?? "")?.[1]);
  expect(shown).toBeCloseTo(expectedMs / 1000, 0);
  if (expectedMs <= LIMITS.maxTimedDurationMs) await expect(page.getByTestId("duration-error")).toHaveCount(0);
});
