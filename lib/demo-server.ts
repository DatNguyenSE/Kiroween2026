import "server-only";
import { getDb } from "@/db/client";
import { demoSessions } from "@/db/schema";

/** Anonymous view counter only. Failures never block the demo. */
export async function recordDemoView(): Promise<void> {
  try {
    const db = await getDb();
    await db.insert(demoSessions).values({});
  } catch {
    // The demo works even if the database is unreachable.
  }
}
