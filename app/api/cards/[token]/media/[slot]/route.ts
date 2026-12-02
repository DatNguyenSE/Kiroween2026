import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { mediaAssets } from "@/db/schema";
import { lookupCard } from "@/lib/cards/service";
import { now } from "@/lib/clock";
import { LIMITS } from "@/lib/config";
import { serveMedia } from "@/lib/http";
import { getStorage } from "@/lib/storage/adapter";
import { getTemplate } from "@/lib/templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Private media for a published card. Checks the card's lifetime on every
 * request, independent of cleanup (Requirement 15.4, 16.2), and serves only
 * processed `safe` media (12.6).
 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string; slot: string }> }) {
  const { token, slot } = await params;
  const notFound = () => new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  if (slot !== "greeting" && slot !== "scare") return notFound();
  const r = await lookupCard(token);
  if (r.state === "expired") return new Response("This surprise has expired", { status: 410, headers: { "cache-control": "no-store" } });
  if (r.state !== "ok") return notFound();
  const choice = slot === "greeting" ? r.card.greetingSlot : r.card.scareSlot;
  if (!choice) return notFound();
  if (choice.kind === "template") {
    const t = getTemplate(choice.templateId);
    const clip = t?.kind === "video" ? (slot === "greeting" ? t.greeting : t.scare) : undefined;
    return clip ? Response.redirect(new URL(clip.src, req.url), 302) : notFound();
  }
  const db = await getDb();
  const [a] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, choice.mediaAssetId)).limit(1);
  if (!a || a.status !== "safe" || !a.processedPathname || a.cardId !== r.card.id) return notFound();
  const storage = await getStorage();
  // A signed URL never outlives the card.
  const ttl = Math.max(1, Math.min(LIMITS.signedReadTtlSeconds, Math.floor((r.card.expiryAt.getTime() - now().getTime()) / 1000)));
  const target = await storage.readTarget(a.processedPathname, ttl);
  return serveMedia(req, target, a.containerFormat === "webm" ? "video/webm" : "video/mp4");
}
