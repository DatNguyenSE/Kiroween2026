import fs from "node:fs";
import path from "node:path";
import { isProduction, testHooksEnabled } from "./config";

/**
 * The only time source for expiry and cleanup (Requirement 16.4).
 * Outside production it can be overridden by CLOCK_OVERRIDE_ISO or, when
 * E2E_TEST_HOOKS=1, by a file written through the test-only clock endpoint.
 */
export const CLOCK_FILE = path.join(process.cwd(), ".local-db", "clock-override.json");

export function now(): Date {
  if (isProduction()) return new Date();
  const fromEnv = process.env.CLOCK_OVERRIDE_ISO?.trim();
  if (fromEnv) {
    const d = new Date(fromEnv);
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (testHooksEnabled()) {
    try {
      const raw = JSON.parse(fs.readFileSync(CLOCK_FILE, "utf8")) as { offsetMs?: number };
      if (typeof raw.offsetMs === "number") return new Date(Date.now() + raw.offsetMs);
    } catch {
      // no override file
    }
  }
  return new Date();
}

export function setTestClockOffset(offsetMs: number | null): void {
  if (!testHooksEnabled()) throw new Error("Test clock is disabled.");
  fs.mkdirSync(path.dirname(CLOCK_FILE), { recursive: true });
  if (offsetMs === null) {
    fs.rmSync(CLOCK_FILE, { force: true });
  } else {
    fs.writeFileSync(CLOCK_FILE, JSON.stringify({ offsetMs }));
  }
}
