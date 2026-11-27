import { defineConfig } from "drizzle-kit";

// `npm run db:generate` writes SQL to ./drizzle.
// `npm run migrate` applies it to Supabase over the direct connection (DIRECT_URL).
// Local PGlite applies the same SQL automatically on first use (db/client.ts).
export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
