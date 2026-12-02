import "server-only";
import { and, eq, inArray, isNull, lt, lte, ne } from "drizzle-orm";
import { getDb } from "@/db/client";
import { cards, demoSessions, emailSends, mediaAssets, rateLimitCounters } from "@/db/schema";
import { now } from "./clock";
import { getStorage } from "./storage/adapter";

export interface CleanupReport {
  keepAlive: boolean;
  expiredCardsPurged: number;
  abandonedUploadsDeleted: number;
  objectsDeleted: string[];
  failures: Array<{ kind: "card" | "upload"; id: string; reason: string }>;
}

/**
 * Daily cleanup (Requirement 16.5, 17). Order per card: delete storage
 * objects first, then clear the references, then reduce the card row to the
 * minimal expired metadata. Template files are never media_assets rows, so
 * they can't be selected here (17.3). A failure is recorded and retried on the
 * next run without stopping the batch (17.4).
 */
export async function runCleanup(batchSize = 200): Promise<CleanupReport> {
  const db = await getDb();
  const storage = await getStorage();
  const t = now();
  const report: CleanupReport = { keepAlive: false, expiredCardsPurged: 0, abandonedUploadsDeleted: 0, objectsDeleted: [], failures: [] };

  // Keep-alive: one real query so the Supabase Free project registers activity (A18).
  await db.select({ id: demoSessions.id }).from(demoSessions).limit(1);
  report.keepAlive = true;

  const expired = await db
    .select({ id: cards.id })
    .from(cards)
    .where(and(lte(cards.expiryAt, t), ne(cards.status, "purged")))
    .limit(batchSize);
  for (const c of expired) {
    try {
      const assets = await db.select().from(mediaAssets).where(eq(mediaAssets.cardId, c.id));
      const paths = assets.flatMap((a) => [a.originalPathname, a.processedPathname]).filter((p): p is string => !!p && p !== "pending");
      await storage.delete(paths);
      report.objectsDeleted.push(...paths);
      await db.transaction(async (tx) => {
        if (assets.length) await tx.delete(mediaAssets).where(inArray(mediaAssets.id, assets.map((a) => a.id)));
        await tx.delete(emailSends).where(eq(emailSends.cardId, c.id));
        await tx
          .update(cards)
          .set({
            status: "purged",
            publishRequestId: null,
            recipientName: null,
            occasion: null,
            customOccasion: null,
            openingText: null,
            finalMessage: null,
            senderDisplayName: null,
            isAnonymous: false,
            spiritWord: null,
            spiritClue: null,
            greetingSlot: null,
            scareSlot: null,
            overlayTextStyle: null,
            finalMessageStyle: null,
            scareGainDb: null,
            timedDurationMs: null,
          })
          .where(eq(cards.id, c.id));
      });
      report.expiredCardsPurged += 1;
    } catch (e) {
      report.failures.push({ kind: "card", id: c.id, reason: (e as Error).message });
    }
  }

  const abandoned = await db
    .select()
    .from(mediaAssets)
    .where(and(isNull(mediaAssets.cardId), lte(mediaAssets.abandonedCutoffAt, t)))
    .limit(batchSize);
  for (const a of abandoned) {
    try {
      const paths = [a.originalPathname, a.processedPathname].filter((p): p is string => !!p && p !== "pending");
      await storage.delete(paths);
      report.objectsDeleted.push(...paths);
      await db.delete(mediaAssets).where(eq(mediaAssets.id, a.id));
      report.abandonedUploadsDeleted += 1;
    } catch (e) {
      await db.update(mediaAssets).set({ cleanupFailedAt: t }).where(eq(mediaAssets.id, a.id)).catch(() => undefined);
      report.failures.push({ kind: "upload", id: a.id, reason: (e as Error).message });
    }
  }

  await db.delete(rateLimitCounters).where(lt(rateLimitCounters.windowStart, new Date(t.getTime() - 2 * 24 * 60 * 60 * 1000)));
  // Keep the anonymous demo counter small; a few recent rows remain for the keep-alive query.
  await db.delete(demoSessions).where(lt(demoSessions.viewedAt, new Date(t.getTime() - 30 * 24 * 60 * 60 * 1000)));
  return report;
}
