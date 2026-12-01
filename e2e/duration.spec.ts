import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { LIMITS, RITUAL } from "../lib/config";
import { fillBasics, uploadSlot, waitReady } from "./helpers";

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

// Scenario 3 (Req 27.5): the true timed duration above 30 s is rejected.
// A Congrats Dread card counts the greeting, the ritual fake-out (RITUAL.fakeoutMs) and the jumpscare (Requirement 41).
test("a 26 s greeting with the fake-out and the built-in scare is rejected in the UI and the API", async ({ page }) => {
  const expectedMs = LONG_GREETING_MS + RITUAL.fakeoutMs + congratsScareMs + LIMITS.transitionAddedMs;
  // Keep the case clearly over the limit (at least 1 s), whatever the built-in scare clip is.
  expect(expectedMs).toBeGreaterThanOrEqual(LIMITS.maxTimedDurationMs + 1000);
  await fillBasics(page, { recipient: "Pat", occasion: "congrats" });
  await uploadSlot(page, "greeting", "long-greeting.mp4");
  await waitReady(page, "greeting");
  const total = page.getByTestId("duration-total");
  await expect(total).toContainText(/3\d\.\d s \/ 30 s/);
  // 26 s greeting + 1.5 s fake-out + the scare clip: the meter matches the server formula (lib/cards/duration.ts).
  const shown = Number(/(\d+\.\d) s \/ 30 s/.exec((await total.textContent()) ?? "")?.[1]);
  expect(shown).toBeCloseTo(expectedMs / 1000, 0);
  await expect(page.getByTestId("duration-error")).toContainText("seconds over the limit");
  // Steps open in order, so a card over the limit cannot reach Preview & seal.
  await page.getByTestId("step-next").click();
  await expect(page.getByTestId("form-error")).toContainText("over the limit");
  await expect(page.getByTestId("creator")).toHaveAttribute("data-step", "clips");
  await expect(page.getByTestId("step-seal")).toBeDisabled();
  await expect(page.getByTestId("publish")).toHaveCount(0);
  await expect(page.getByTestId("share-panel")).toHaveCount(0);

  // Forged request claiming a short duration: the server re-measures and refuses.
  const status = await page.evaluate(async () => {
    const sign = await fetch("/api/uploads/sign", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slot: "greeting", mime: "video/mp4", bytes: 100 }) });
    return sign.status;
  });
  expect(status).toBe(201);
  const api = await page.request.post("/api/cards", {
    data: {
      publishRequestId: `forged-${Date.now()}-padpadpadpad`,
      recipientName: "Pat",
      occasion: "congrats",
      openingText: "Hi",
      finalMessage: "Bye",
      timedDurationMs: 1000,
      greeting: { kind: "template", templateId: "congrats-dread" },
      scare: { kind: "upload", mediaAssetId: "00000000-0000-0000-0000-000000000000", secret: "x" },
    },
  });
  expect(api.status()).toBe(400);
});
