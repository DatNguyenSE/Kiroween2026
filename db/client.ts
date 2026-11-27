import path from "node:path";
import fs from "node:fs";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = ReturnType<typeof drizzlePostgres<typeof schema>>;

type GlobalDb = { __wishDreadDb?: Promise<Db> };
const g = globalThis as unknown as GlobalDb;

export const MIGRATIONS_DIR = path.join(process.cwd(), "drizzle");

/**
 * Supabase Postgres when DATABASE_URL is set (Supavisor transaction pooler,
 * prepare: false). Otherwise a file-backed PGlite database in .local-db/ so
 * local development needs no credentials (Requirement 23.6).
 */
async function create(): Promise<Db> {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    const client = postgres(url, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10 });
    return drizzlePostgres(client, { schema });
  }
  if (process.env.NODE_ENV === "production" && process.env.VERCEL) {
    throw new Error("DATABASE_URL is required in production.");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".local-db", "pglite");
  if (!dataDir.startsWith("memory://")) fs.mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzlePglite(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  if (!g.__wishDreadDb) {
    g.__wishDreadDb = create().catch((err) => {
      g.__wishDreadDb = undefined;
      throw err;
    });
  }
  return g.__wishDreadDb;
}

/** Test helper: drop the cached connection so a fresh database is created. */
export function resetDbForTests(): void {
  g.__wishDreadDb = undefined;
}
