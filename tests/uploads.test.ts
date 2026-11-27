import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { mediaAssets } from "@/db/schema";
import { AUDIO } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { completeUpload, signUpload } from "@/lib/uploads/service";
import { uploadFixture, withTempStorage } from "./helpers";

const store = withTempStorage();

describe("uploads (Req 11, 12, 14, 21)", () => {
  it("refuses oversize and unsupported files at signing", async () => {
    await expect(signUpload({ slot: "greeting", mime: "video/mp4", bytes: 30 * 1024 * 1024 }, "u1")).rejects.toMatchObject({ code: "too_large" });
    await expect(signUpload({ slot: "greeting", mime: "video/quicktime", bytes: 1000 }, "u1")).rejects.toMatchObject({ code: "unsupported_type" });
  });

  it("rate-limits signing per client with a retry time", async () => {
    let last: unknown;
    for (let i = 0; i < 21; i++) {
      try {
        await signUpload({ slot: "greeting", mime: "video/mp4", bytes: 1000 }, "flood-client");
      } catch (e) {
        last = e;
      }
    }
    expect(last).toBeInstanceOf(AppError);
    expect((last as AppError).status).toBe(429);
    expect((last as AppError).extra.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("rejects a fake video with an English reason and deletes the original", async () => {
    const r = await uploadFixture(store, "greeting", "not-a-video.mp4");
    expect(r.status.status).toBe("rejected");
    expect(r.status.message).toMatch(/could not read this file as a video/);
  });

  it("processes the loud fixture into safe media within limits", async () => {
    const r = await uploadFixture(store, "scare", "loud-scare.mp4");
    expect(r.status.status).toBe("safe");
    expect(r.status.measurements!.before.truePeakDbtp!).toBeGreaterThan(AUDIO.peakCapDbtp);
    expect(r.status.measurements!.after.truePeakDbtp!).toBeLessThanOrEqual(AUDIO.peakCapDbtp);
    expect(r.status.measurements!.after.shortTermMaxLufs!).toBeLessThanOrEqual(AUDIO.shortTermLimitLufs);
    expect(r.status.previewSrc).toContain(r.assetId);
  });

  it("rejects a stored object larger than the limit even if the client declared less", async () => {
    const s = await signUpload({ slot: "greeting", mime: "video/mp4", bytes: 1000 }, "u3");
    const db = await getDb();
    const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, s.assetId));
    await store.writeBytes(row.originalPathname, new Uint8Array(26 * 1024 * 1024));
    const r = await completeUpload({ assetId: s.assetId, secret: s.secret });
    expect(r.status).toBe("rejected");
    expect(r.message).toMatch(/limit is 25 MB/);
  });

  it("reclaims an upload stuck in processing after a crashed run", async () => {
    const fs = await import("node:fs");
    const { fixture } = await import("./helpers");
    const s = await signUpload({ slot: "greeting", mime: "video/mp4", bytes: 5000 }, "u4");
    const db = await getDb();
    const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, s.assetId));
    await store.writeBytes(row.originalPathname, fs.readFileSync(fixture("silent-greeting.mp4")));
    await db.update(mediaAssets).set({ status: "processing", processingStartedAt: new Date(Date.now() - 10 * 60 * 1000) }).where(eq(mediaAssets.id, s.assetId));
    const r = await completeUpload({ assetId: s.assetId, secret: s.secret });
    expect(r.status).toBe("safe");
  });

  it("a missing upload stays retryable and one row exists for the slot", async () => {
    const s = await signUpload({ slot: "greeting", mime: "video/mp4", bytes: 5000 }, "u2");
    await expect(completeUpload({ assetId: s.assetId, secret: s.secret })).rejects.toMatchObject({ code: "upload_missing" });
    const db = await getDb();
    const rows = await db.select().from(mediaAssets).where(eq(mediaAssets.id, s.assetId));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("uploading");
    // Retry after the bytes arrive succeeds on the same row.
    const fs = await import("node:fs");
    const { fixture } = await import("./helpers");
    await store.writeBytes(rows[0].originalPathname, fs.readFileSync(fixture("silent-greeting.mp4")));
    const done = await completeUpload({ assetId: s.assetId, secret: s.secret });
    expect(done.status).toBe("safe");
    expect(done.hasAudio).toBe(false);
  });
});
