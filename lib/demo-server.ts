import "server-only";
import { getDb } from "@/db/client";
import { demoSessions } from "@/db/schema";

/**
 * Anonymous view counter only. It never blocks the demo: if the database is
 * slow or paused, the page renders after at most 1.5 s without counting.
 */
export async function recordDemoView(): Promise<void> {
  const write = (async () => {
    const db = await getDb();
    await db.insert(demoSessions).values({});
  })().catch(() => undefined);
  await Promise.race([write, new Promise((resolve) => setTimeout(resolve, 1500))]);
}
