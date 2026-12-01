import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import DemoPage, { metadata } from "@/app/demo/page";
import { getDb } from "@/db/client";
import { cards, demoSessions } from "@/db/schema";
import { AUTO_STYLES, CARD_AUTO_OVERLAY } from "@/lib/cards/defaults";
import { ghostTwin } from "@/lib/cards/ghost";
import { isDemoEnabled } from "@/lib/config";
import { DEMO_LETTER, demoCard } from "@/lib/demo";
import { ritualFor } from "@/lib/rituals";
import { templateFor } from "@/lib/templates";

beforeEach(() => {
  delete process.env.DEMO_ENABLED;
});
afterEach(() => {
  delete process.env.DEMO_ENABLED;
  delete process.env.CLOCK_OVERRIDE_ISO;
});

/** Every element and string in a server-rendered tree, without rendering client components. */
function walk(node: ReactNode, out: { elements: ReactElement<Record<string, unknown>>[]; text: string[] } = { elements: [], text: [] }) {
  if (node === null || node === undefined || typeof node === "boolean") return out;
  if (typeof node === "string" || typeof node === "number") {
    out.text.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    for (const child of node) walk(child, out);
    return out;
  }
  if (isValidElement<Record<string, unknown>>(node)) {
    out.elements.push(node);
    walk(node.props.children as ReactNode, out);
  }
  return out;
}

const TWIST = /jump ?scare|horror|scare|warning|terror|dread/i;
/** Twist words outside the product name "Wish & Dread". */
const twist = (s: string) => s.replaceAll("Wish & Dread", "").match(TWIST);

describe("judge demo switch (Req 18.5, 18.6, 44.6)", () => {
  it("is on by default and off only with DEMO_ENABLED=false", () => {
    expect(isDemoEnabled()).toBe(true);
    process.env.DEMO_ENABLED = "true";
    expect(isDemoEnabled()).toBe(true);
    process.env.DEMO_ENABLED = " FALSE ";
    expect(isDemoEnabled()).toBe(false);
  });

  it("shows the English unavailable page and no player when switched off", async () => {
    process.env.DEMO_ENABLED = "false";
    const tree = walk(await DemoPage());
    expect(tree.elements.some((e) => e.props["data-testid"] === "demo-off")).toBe(true);
    expect(tree.text.join(" ")).toContain("The demo is closed");
    expect(tree.elements.some((e) => "card" in e.props)).toBe(false);
  });
});

describe("the judges' letter (Req 44)", () => {
  it("is the Christmas Dread animated card with the unwrap ritual", () => {
    const d = demoCard();
    const t = templateFor("christmas", "dread");
    if (t.kind !== "card") throw new Error("expected the Christmas Dread template to be an animated card");
    expect(d.mood).toBe("dread");
    expect(d.theme).toBe("christmas");
    expect(d.kind).toBe("card");
    expect(d.cardTheme).toBe("christmas");
    expect(ritualFor(d.theme)).toBe("unwrap");
    // Durations come from the manifest; an animated card has no media files.
    expect(d.greeting).toEqual({ src: "", durationMs: t.card.durationMs, hasAudio: false, integratedLufs: null });
    expect(d.scare).toEqual({ src: "", durationMs: t.card.transitionMs, hasAudio: false, integratedLufs: null });
    expect(d.overlayStyle).toEqual(CARD_AUTO_OVERLAY.christmas.dread);
    expect(d.finalStyle).toEqual(AUTO_STYLES.dread.final);
  });

  it("is addressed to the judges from the team, with a sincere thank-you (44.1, 44.2)", () => {
    const d = demoCard();
    expect(d.recipientName).toBe("the Kiroween judges");
    expect(d.senderName).toBe("the Wish & Dread team");
    expect(d.openingText).toBe("Merry Kiroween, judges!");
    expect(d.finalMessage).toBe(DEMO_LETTER.finalMessage);
    expect(d.finalMessage).toMatch(/^Thank you/);
    expect(d.finalMessage).toMatch(/judges|letter/);
    // The Ghost_Text keeps the address and turns the greeting.
    const ghost = ghostTwin(d.openingText, "christmas", d.recipientName);
    expect(ghost).not.toBe(d.openingText);
    expect(ghost).toContain("judges");
  });

  it("keeps the envelope, title and metadata twist-free (44.3, 8.2, 8.11)", () => {
    const d = demoCard();
    // What the envelope shows: "For the Kiroween judges", "Sealed by the Wish & Dread team".
    for (const s of [`For ${d.recipientName}`, `Sealed by ${d.senderName}`, d.openingText]) expect(twist(s), s).toBeNull();
    const og = metadata.openGraph as { title?: string; description?: string } | undefined;
    for (const s of [metadata.title, metadata.description, og?.title, og?.description]) {
      expect(typeof s).toBe("string");
      expect(twist(s as string), s as string).toBeNull();
    }
    expect(String(metadata.title)).toContain("Kiroween judges");
  });

  it("renders the letter, counts the view, creates no card and ignores expiry a year ahead (44.5, 18.3, 18.4)", async () => {
    process.env.CLOCK_OVERRIDE_ISO = "2027-12-02T00:00:00.000Z";
    const db = await getDb();
    const cardsBefore = (await db.select().from(cards)).length;
    const viewsBefore = (await db.select().from(demoSessions)).length;
    const tree = walk(await DemoPage());
    const player = tree.elements.find((e) => "card" in e.props);
    expect(player, "the page renders the shared player").toBeDefined();
    expect(player!.props.mode).toBe("demo");
    expect(player!.props.card).toEqual(demoCard());
    expect(tree.text.join(" ")).toContain("A thank-you letter for the Kiroween judges");
    expect(twist(tree.text.join(" "))).toBeNull();
    expect((await db.select().from(cards)).length).toBe(cardsBefore);
    expect((await db.select().from(demoSessions)).length).toBe(viewsBefore + 1);
  });
});
