import crypto from "node:crypto";
import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { apiPublish, apiUpload, openAsRecipient, uploadSlotInput } from "./helpers";

// Scenario 4 (Req 27.6): the deliberately loud upload is turned down, and preview and recipient get the
// same processed file. The Dread Creator has no clips step any more, so the jumpscare upload goes through
// the uploader's API (sign, PUT, complete); the processing and the served bytes are unchanged.
test("loud upload is attenuated; preview and recipient use the same processed media", async ({ page, browser }, info) => {
  const up = await apiUpload(page, "scare", "loud-scare.mp4");
  const body = up.status;
  expect(body.status).toBe("safe");
  expect(body.message ?? "").not.toMatch(/reject/i);
  expect(body.measurements!.before.truePeakDbtp).toBeGreaterThan(-1.5);
  expect(body.measurements!.after.truePeakDbtp).toBeLessThanOrEqual(-1.5);
  expect(body.measurements!.after.shortTermMaxLufs).toBeLessThanOrEqual(-14);

  const previewBytes = await page.request.get(body.previewSrc!).then((r) => r.body());
  const link = await apiPublish(page, { mood: "dread", occasion: "congrats", recipientName: "Lee", senderName: "Kim", scare: uploadSlotInput(up) });
  const token = link.split("/c/")[1];
  const { ctx, r } = await openAsRecipient(browser, page, link);
  // The recipient gets the closed wooden box; nothing plays before Open the box.
  await expect(r.getByTestId("wood-box")).toHaveAttribute("data-stage", "closed", { timeout: 60_000 });
  const recipientBytes = await r.request.get(`/api/cards/${token}/media/scare`).then((x) => x.body());
  const hash = (b: Buffer) => crypto.createHash("sha256").update(b).digest("hex");
  expect(hash(recipientBytes)).toBe(hash(previewBytes));
  // The preview URL stops working once the upload belongs to a published card.
  expect((await page.request.get(body.previewSrc!)).status()).toBe(404);
  await ctx.close();
  if (info.project.name === "chromium-desktop") {
    fs.mkdirSync("docs/evidence", { recursive: true });
    fs.writeFileSync(
      "docs/evidence/loud-e2e.json",
      JSON.stringify({ project: info.project.name, measuredAt: new Date().toISOString(), via: "uploader API", measurements: body.measurements, sameBytesInPreviewAndRecipient: true, sha256: hash(recipientBytes) }, null, 2) + "\n",
    );
  }
});
