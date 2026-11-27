import { timingSafeEqual } from "node:crypto";
import { runCleanup } from "@/lib/cleanup";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Vercel Cron sends GET with Authorization: Bearer $CRON_SECRET (Requirement 17.5, 17.7). */
export async function GET(req: Request) {
  if (!authorized(req)) return json({ error: { code: "unauthorized", message: "Unauthorized." } }, { status: 401 });
  const report = await runCleanup();
  console.info("cleanup", { purged: report.expiredCardsPurged, abandoned: report.abandonedUploadsDeleted, failures: report.failures.length });
  return json(report, { status: report.failures.length ? 207 : 200 });
}
