import { sendInvite } from "@/lib/email/send";
import { handle, json, readJson } from "@/lib/http";
import { clientKey } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    const { token } = await params;
    const outcome = await sendInvite(token, await readJson(req), clientKey(req), new URL(req.url).origin);
    return json(outcome, { status: outcome.status === "failed" ? 502 : 200 });
  });
}
