import { lookupCard, toPlayable } from "@/lib/cards/service";
import { NOT_FOUND, AppError } from "@/lib/errors";
import { handle, json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Read-only. Malformed and unknown tokens get the same 404 body (Requirement 15.6). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    const { token } = await params;
    const r = await lookupCard(token);
    if (r.state === "not_found") throw NOT_FOUND();
    if (r.state === "expired") throw new AppError(410, "expired", "This surprise has expired");
    return json({ card: await toPlayable(r.card) });
  });
}
