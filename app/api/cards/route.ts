import { publishCard } from "@/lib/cards/service";
import { handle, json, readJson } from "@/lib/http";
import { clientKey } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson(req);
    const result = await publishCard(body, clientKey(req));
    return json({ token: result.token, path: `/c/${result.token}`, expiryAt: result.expiryAt, reused: result.reused }, { status: result.reused ? 200 : 201 });
  });
}
