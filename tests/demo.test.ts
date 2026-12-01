import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { cards } from "@/db/schema";
import { isDemoEnabled } from "@/lib/config";
import { demoCard } from "@/lib/demo";
import { templateFor } from "@/lib/templates";

beforeEach(() => {
  delete process.env.DEMO_ENABLED;
});
afterEach(() => {
  delete process.env.DEMO_ENABLED;
  delete process.env.CLOCK_OVERRIDE_ISO;
});

describe("judge demo (Req 18)", () => {
  it("is on by default and off only with DEMO_ENABLED=false", () => {
    expect(isDemoEnabled()).toBe(true);
    process.env.DEMO_ENABLED = "true";
    expect(isDemoEnabled()).toBe(true);
    process.env.DEMO_ENABLED = " FALSE ";
    expect(isDemoEnabled()).toBe(false);
  });

  it("uses only bundled template media and creates no card", async () => {
    process.env.CLOCK_OVERRIDE_ISO = "2030-01-01T00:00:00.000Z";
    const db = await getDb();
    const before = (await db.select().from(cards)).length;
    const d = demoCard();
    const t = templateFor("anniversary", "dread");
    if (t.kind !== "video") throw new Error("expected a video template");
    expect(d.greeting.src).toBe(t.greeting.src);
    expect(d.scare!.src).toBe(t.scare!.src);
    expect(d.finalMessage).toMatch(/love you/);
    expect((await db.select().from(cards)).length).toBe(before);
  });
});
