import { setTestClockOffset, now } from "@/lib/clock";
import { testHooksEnabled } from "@/lib/config";
import { json, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Test-only clock control. Returns 404 unless NODE_ENV != production and E2E_TEST_HOOKS=1. */
export async function POST(req: Request) {
  if (!testHooksEnabled()) return new Response("Not found", { status: 404 });
  const body = (await readJson(req)) as { offsetMs?: number | null };
  setTestClockOffset(typeof body.offsetMs === "number" ? body.offsetMs : null);
  return json({ now: now().toISOString() });
}
