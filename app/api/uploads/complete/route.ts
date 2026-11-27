import { handle, json, readJson } from "@/lib/http";
import { completeUpload } from "@/lib/uploads/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Validation and loudness processing of a clip up to 25 MB / 30 s.
export const maxDuration = 300;

export async function POST(req: Request) {
  return handle(async () => json(await completeUpload(await readJson(req))));
}
