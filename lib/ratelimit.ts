import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { rateLimitCounters } from "@/db/schema";
import { now } from "./clock";
import { testHooksEnabled } from "./config";
import { AppError } from "./errors";
import { saltedHash } from "./cards/token";

/**
 * Fixed-window counter stored in Postgres (design.md A3). One atomic upsert
 * per request, so concurrent serverless instances share the same count.
 */
export async function hit(scope: string, key: string, limit: number, windowMs: number): Promise<{ ok: boolean; count: number; retryAfterSeconds: number }> {
  const t = now().getTime();
  const windowStart = Math.floor(t / windowMs) * windowMs;
  const bucketKey = `${scope}:${key}:${windowStart}`.slice(0, 160);
  const db = await getDb();
  const rows = await db
    .insert(rateLimitCounters)
    .values({ bucketKey, windowStart: new Date(windowStart), count: 1 })
    .onConflictDoUpdate({ target: rateLimitCounters.bucketKey, set: { count: sql`${rateLimitCounters.count} + 1` } })
    .returning({ count: rateLimitCounters.count });
  const count = rows[0]?.count ?? 1;
  const retryAfterSeconds = Math.max(1, Math.ceil((windowStart + windowMs - t) / 1000));
  return { ok: count <= limit, count, retryAfterSeconds };
}

export async function enforce(scope: string, key: string, limit: number, windowMs: number, what: string): Promise<void> {
  // E2E runs every browser project from one address; widen per-client limits there only (never in production).
  const effective = testHooksEnabled() && scope !== "email-card" ? limit * 50 : limit;
  const r = await hit(scope, key, effective, windowMs);
  if (!r.ok) {
    const minutes = Math.ceil(r.retryAfterSeconds / 60);
    throw new AppError(429, "rate_limited", `Too many ${what} for now. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`, {
      retryAfterSeconds: r.retryAfterSeconds,
    });
  }
}

/** Hashed client key from the forwarded address. Raw addresses are never stored. */
export function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = fwd || req.headers.get("x-real-ip") || "local";
  return saltedHash("client", ip).slice(0, 32);
}

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
