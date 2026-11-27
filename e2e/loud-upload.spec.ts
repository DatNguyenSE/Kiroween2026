import crypto from "node:crypto";
import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { fillBasics, openAsRecipient, publish, uploadSlot, waitReady } from "./helpers";

// Scenario 4 (Req 27.6): the deliberately loud upload is turned down, and
// preview and recipient play the same processed file.
test("loud upload is attenuated; preview and recipient use the same processed media", async ({ page, browser }, info) => {
  await fillBasics(page, { recipient: "Lee", occasion: "job-offer", sender: "Kim" });
  const statusResponse = page.waitForResponse((r) => r.url().endsWith("/api/uploads/complete") && r.status() === 200, { timeout: 90_000 });
  await uploadSlot(page, "scare", "loud-scare.mp4");
  const body = await (await statusResponse).json();
  await waitReady(page, "scare");
  await expect(page.getByTestId("scare-status")).toContainText(/turned down \d+\.\d dB/);
  expect(body.status).toBe("safe");
  expect(body.measurements.before.truePeakDbtp).toBeGreaterThan(-1.5);
  expect(body.measurements.after.truePeakDbtp).toBeLessThanOrEqual(-1.5);
  expect(body.measurements.after.shortTermMaxLufs).toBeLessThanOrEqual(-14);

  const previewBytes = await page.request.get(body.previewSrc).then((r) => r.body());
  const link = await publish(page);
  const token = link.split("/c/")[1];
  const { ctx, r } = await openAsRecipient(browser, page, link);
  const recipientBytes = await r.request.get(`/api/cards/${token}/media/scare`).then((x) => x.body());
  const hash = (b: Buffer) => crypto.createHash("sha256").update(b).digest("hex");
  expect(hash(recipientBytes)).toBe(hash(previewBytes));
  // The preview URL stops working once the upload belongs to a published card.
  expect((await page.request.get(body.previewSrc)).status()).toBe(404);
  await ctx.close();
  if (info.project.name === "chromium-desktop") {
    fs.mkdirSync("docs/evidence", { recursive: true });
    fs.writeFileSync(
      "docs/evidence/loud-e2e.json",
      JSON.stringify({ project: info.project.name, measuredAt: new Date().toISOString(), measurements: body.measurements, sameBytesInPreviewAndRecipient: true, sha256: hash(recipientBytes) }, null, 2) + "\n",
    );
  }
});
