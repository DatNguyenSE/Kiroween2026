import { LIMITS } from "@/lib/config";
import { serveMedia } from "@/lib/http";
import { getStorage } from "@/lib/storage/adapter";
import { getAssetForSecret } from "@/lib/uploads/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Private preview of a processed upload for its creator only (needs the upload secret). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const secret = new URL(req.url).searchParams.get("secret") ?? "";
  try {
    const a = await getAssetForSecret(id, secret);
    if (a.status !== "safe" || !a.processedPathname || a.cardId) return new Response("Not found", { status: 404 });
    const storage = await getStorage();
    const target = await storage.readTarget(a.processedPathname, LIMITS.signedReadTtlSeconds);
    return serveMedia(req, target, a.containerFormat === "webm" ? "video/webm" : "video/mp4");
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
