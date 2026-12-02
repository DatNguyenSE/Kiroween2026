import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { LIMITS, RITUAL } from "../lib/config";
import { apiPublish, apiPublishRaw, apiUpload, fillBasics, newRequestId, uploadSlot, uploadSlotInput, waitReady } from "./helpers";

/** The built-in Congrats Dread scare clip, read from the manifest so a clip rebuild cannot silently break the margin. */
const congratsScareMs = (() => {
  const manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), "templates", "manifest.json"), "utf8")) as {
    templates: Array<{ id: string; scare?: { durationMs: number } }>;
  };
  const ms = manifest.templates.find((t) => t.id === "congrats-dread")?.scare?.durationMs;
  if (!ms) throw new Error("templates/manifest.json has no congrats-dread scare clip.");
  return ms;
})();
/** fixtures/long-greeting.mp4 */
const LONG_GREETING_MS = 26_000;

// Scenario 3 (Req 27.5): the true timed duration above 30 s is rejected by the server.
// The server rules did not change in the spirit board sprint: a Dread card still counts its greeting, the
// fake-out (RITUAL.fakeoutMs) and the scare, even though Dread cards now play the spirit board instead.
// The Dread Creator has no clips step, so the over-limit Dread card is built through the uploader's API.
test("a 26 s greeting with the fake-out and the built-in scare is rejected, and a forged duration is ignored (6.1 to 6.3)", async ({ page }) => {
  const expectedMs = LONG_GREETING_MS + RITUAL.fakeoutMs + congratsScareMs + LIMITS.transitionAddedMs;
  // Keep the case clearly over the limit (at least 1 s), whatever the built-in scare clip is.
  expect(expectedMs).toBeGreaterThanOrEqual(LIMITS.maxTimedDurationMs + 1000);
  const greeting = await apiUpload(page, "greeting", "long-greeting.mp4");
  expect(greeting.status.status).toBe("safe");
  expect(Math.abs((greeting.status.durationMs ?? 0) - LONG_GREETING_MS)).toBeLessThan(200);

  const publishRequestId = newRequestId("too-long");
  const tooLong = { mood: "dread" as const, occasion: "congrats", recipientName: "Pat", greeting: uploadSlotInput(greeting), publishRequestId, timedDurationMs: 1000 };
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
    await apiPublish(page, { mood: "wish", occasion: "congrats", recipientName: "Pat", greeting: uploadSlotInput(greeting) });
  }

  // Forged request with an upload that does not exist: refused.
  const forged = await apiPublishRaw(page, {
    mood: "dread",
    occasion: "congrats",
    recipientName: "Pat",
    timedDurationMs: 1000,
    scare: { kind: "upload", mediaAssetId: "00000000-0000-0000-0000-000000000000", secret: "x" },
  });
  expect(forged.status()).toBe(400);
});

test("the Creator meter shows the Wish total from the shared formula (4.6, 6.4)", async ({ page }) => {
  const expectedMs = LONG_GREETING_MS + RITUAL.rewardMs;
  await fillBasics(page, { recipient: "Pat", occasion: "congrats", mood: "wish" });
  await uploadSlot(page, "greeting", "long-greeting.mp4");
  await waitReady(page, "greeting");
  const total = page.getByTestId("duration-total");
  await expect(total).toContainText(/\d+\.\d s \/ 30 s/);
  const shown = Number(/(\d+\.\d) s \/ 30 s/.exec((await total.textContent()) ?? "")?.[1]);
  expect(shown).toBeCloseTo(expectedMs / 1000, 0);
  if (expectedMs <= LIMITS.maxTimedDurationMs) await expect(page.getByTestId("duration-error")).toHaveCount(0);
});
