import { LIMITS } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { handle, json } from "@/lib/http";
import { getStorage } from "@/lib/storage/adapter";
import { LocalStorageAdapter } from "@/lib/storage/local-adapter";
import { getAssetForSecret } from "@/lib/uploads/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Local-development stand-in for the Supabase signed upload URL. Disabled
 * whenever Supabase Storage is configured.
 */
export async function PUT(req: Request) {
  return handle(async () => {
    const storage = await getStorage();
    if (!(storage instanceof LocalStorageAdapter)) throw new AppError(404, "not_found", "Not found.");
    const url = new URL(req.url);
    const asset = await getAssetForSecret(url.searchParams.get("asset") ?? "", url.searchParams.get("secret") ?? "");
    if (asset.status !== "uploading") throw new AppError(409, "not_uploading", "This upload is already being processed.");
    if (!req.body) throw new AppError(400, "empty_file", "The upload was empty. Try again.");
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > LIMITS.maxUploadBytes) {
        await reader.cancel();
        throw new AppError(413, "too_large", `This file is larger than ${LIMITS.maxUploadBytes / 1048576} MB.`);
      }
      chunks.push(value);
    }
    if (total === 0) throw new AppError(400, "empty_file", "The upload was empty. Try again.");
    const bytes = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      bytes.set(c, off);
      off += c.byteLength;
    }
    await storage.writeBytes(asset.originalPathname, bytes);
    return json({ ok: true, bytes: total });
  });
}
