import { handle, json, readJson } from "@/lib/http";
import { clientKey } from "@/lib/ratelimit";
import { signUpload } from "@/lib/uploads/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => json(await signUpload(await readJson(req), clientKey(req)), { status: 201 }));
}
