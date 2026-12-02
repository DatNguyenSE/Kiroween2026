import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { cards, mediaAssets } from "@/db/schema";
import { lookupCard, publishCard } from "@/lib/cards/service";
import { runCleanup } from "@/lib/cleanup";
import { videoClips } from "@/lib/templates";
import { cardBody, setClock, uploadFixture, withTempStorage } from "./helpers";

const store = withTempStorage();
afterEach(() => setClock(null));

describe("expiry and cleanup (Req 16, 17)", () => {
  it("purges expired cards, deletes their media, keeps templates", async () => {
    setClock("2026-11-01T00:00:00.000Z");
    // The bundled Templates are Animated_Cards, which cannot mix with uploads, so both parts are uploads.
    const templatesBefore = fs.readdirSync(path.join(process.cwd(), "public", "templates")).sort();
    const g = await uploadFixture(store, "greeting", "short-greeting.webm");
    const up = await uploadFixture(store, "scare", "loud-scare.mp4");
    const r = await publishCard(cardBody({ greeting: { kind: "upload", mediaAssetId: g.assetId, secret: g.secret }, scare: { kind: "upload", mediaAssetId: up.assetId, secret: up.secret }, spiritWord: "Đạt", spiritClue: "Who wrote this?" }), "k1");
    const db = await getDb();
    const [fresh] = await db.select().from(cards).where(eq(cards.token, r.token));
    expect([fresh.spiritWord, fresh.spiritClue]).toEqual(["DAT", "Who wrote this?"]);
    const [asset] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, up.assetId));
    expect(await store.stat(asset.processedPathname!)).not.toBeNull();

    // Not yet expired: cleanup leaves it alone.
    setClock("2026-11-07T23:59:59.000Z");
    expect((await runCleanup()).expiredCardsPurged).toBe(0);

    setClock("2026-11-08T00:00:01.000Z");
    expect((await lookupCard(r.token)).state).toBe("expired"); // before cleanup runs
    const report = await runCleanup();
    expect(report.keepAlive).toBe(true);
    expect(report.expiredCardsPurged).toBeGreaterThanOrEqual(1);
    expect(report.objectsDeleted).toContain(asset.processedPathname);
    expect(await store.stat(asset.processedPathname!)).toBeNull();
    const [purged] = await db.select().from(cards).where(eq(cards.token, r.token));
    expect(purged.status).toBe("purged");
    expect([purged.recipientName, purged.finalMessage, purged.openingText, purged.senderDisplayName, purged.greetingSlot, purged.spiritWord, purged.spiritClue]).toEqual([null, null, null, null, null, null, null]);
    expect(purged.publishedAt).toBeInstanceOf(Date);
    for (const { clip } of videoClips()) expect(fs.existsSync(path.join(process.cwd(), clip.file))).toBe(true);
    expect(fs.readdirSync(path.join(process.cwd(), "public", "templates")).sort()).toEqual(templatesBefore);
  });

  it("deletes abandoned uploads after 24 hours", async () => {
    setClock("2026-11-10T00:00:00.000Z");
    const up = await uploadFixture(store, "greeting", "silent-greeting.mp4");
    setClock("2026-11-10T23:00:00.000Z");
    await runCleanup();
    const db = await getDb();
    expect(await db.select().from(mediaAssets).where(eq(mediaAssets.id, up.assetId))).toHaveLength(1);
    setClock("2026-11-11T00:00:01.000Z");
    const report = await runCleanup();
    expect(report.abandonedUploadsDeleted).toBeGreaterThanOrEqual(1);
    expect(await db.select().from(mediaAssets).where(eq(mediaAssets.id, up.assetId))).toHaveLength(0);
  });

  it("a failed deletion is recorded and retried without stopping the batch", async () => {
    setClock("2026-11-12T00:00:00.000Z");
    const a = await uploadFixture(store, "greeting", "silent-greeting.mp4");
    const b = await uploadFixture(store, "greeting", "silent-greeting.mp4");
    setClock("2026-11-13T01:00:00.000Z");
    const original = store.delete.bind(store);
    const spy = vi.spyOn(store, "delete").mockImplementationOnce(async () => {
      throw new Error("storage down");
    });
    const first = await runCleanup();
    expect(first.failures.length).toBe(1);
    const db = await getDb();
    const remaining = await db.select().from(mediaAssets).where(eq(mediaAssets.id, a.assetId));
    const other = await db.select().from(mediaAssets).where(eq(mediaAssets.id, b.assetId));
    expect(remaining.length + other.length).toBe(1);
    spy.mockImplementation(original);
    const second = await runCleanup();
    expect(second.failures).toEqual([]);
    expect(await db.select().from(mediaAssets).where(eq(mediaAssets.id, a.assetId))).toHaveLength(0);
    expect(await db.select().from(mediaAssets).where(eq(mediaAssets.id, b.assetId))).toHaveLength(0);
  });
});
