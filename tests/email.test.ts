import { afterEach, describe, expect, it, vi } from "vitest";
import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { emailSends, mockMailbox } from "@/db/schema";
import { publishCard } from "@/lib/cards/service";
import { BrevoEmailAdapter } from "@/lib/email/brevo-adapter";
import { sendInvite } from "@/lib/email/send";
import { buildInvite, headerSafe } from "@/lib/email/template";
import { cardBody, withTempStorage } from "./helpers";

withTempStorage();
afterEach(() => {
  delete process.env.E2E_TEST_HOOKS;
});

describe("invitation template (Req 19)", () => {
  it("names the sender or stays a mystery", () => {
    expect(buildInvite({ senderName: "Alex", link: "https://x/c/t" }).subject).toBe("You have a surprise from Alex");
    const anon = buildInvite({ senderName: null, link: "https://x/c/t" });
    expect(anon.subject).toBe("You have a mystery letter");
    expect(anon.html + anon.text).not.toMatch(/Alex/);
  });

  it("hides the twist and has a plain-text fallback", () => {
    const m = buildInvite({ senderName: "Alex", link: "https://x/c/t" });
    const all = (m.html + m.text + m.subject).toLowerCase().replace(/wish (&amp;|&) dread/g, "");
    expect(all).not.toMatch(/scare|horror|jump|terror|dread|fright/);
    expect(m.text).toContain("https://x/c/t");
    expect(m.html).not.toMatch(/<video|<img/);
  });

  it("escapes markup and strips header injection", () => {
    const m = buildInvite({ senderName: '<script>alert(1)</script>\r\nBcc: evil@x.com', link: "https://x/c/t" });
    expect(m.html).not.toContain("<script>");
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(headerSafe("a\nb")).toBe("a b");
  });
});

describe("sending (Req 20)", () => {
  it("named and anonymous sends land in the labeled mock mailbox", async () => {
    const named = await publishCard(cardBody({ senderName: "Riley" }), "e1");
    const r1 = await sendInvite(named.token, { email: "friend@example.com" }, "e1", "http://localhost:3000");
    expect(r1).toMatchObject({ status: "accepted", provider: "mock", duplicate: false });
    expect(r1.message).toMatch(/No real email was sent/);
    const anon = await publishCard(cardBody({ anonymous: true, senderName: "Riley" }), "e1");
    await sendInvite(anon.token, { email: "friend@example.com" }, "e1", "http://localhost:3000");
    const db = await getDb();
    const [latest] = await db.select().from(mockMailbox).orderBy(desc(mockMailbox.createdAt)).limit(1);
    expect(latest.subject).toBe("You have a mystery letter");
    expect(latest.html + latest.text).not.toContain("Riley");
    expect(latest.text).toContain(`/c/${anon.token}`);
  });

  it("does not send twice on a repeated submit", async () => {
    const c = await publishCard(cardBody(), "e2");
    const db = await getDb();
    const before = (await db.select().from(mockMailbox)).length;
    const [a, b] = await Promise.all([
      sendInvite(c.token, { email: "dup@example.com" }, "e2", "http://localhost:3000"),
      sendInvite(c.token, { email: "DUP@example.com" }, "e2", "http://localhost:3000"),
    ]);
    const c3 = await sendInvite(c.token, { email: "dup@example.com" }, "e2", "http://localhost:3000");
    expect([a.duplicate, b.duplicate].filter(Boolean)).toHaveLength(1);
    expect(c3.duplicate).toBe(true);
    expect((await db.select().from(mockMailbox)).length).toBe(before + 1);
  });

  it("a provider failure is reported as failed and the card still works", async () => {
    process.env.E2E_TEST_HOOKS = "1";
    const c = await publishCard(cardBody(), "e3");
    const r = await sendInvite(c.token, { email: "nobody@fail.test" }, "e3", "http://localhost:3000");
    expect(r.status).toBe("failed");
    expect(r.message).toMatch(/copy the link/);
    const { lookupCard } = await import("@/lib/cards/service");
    expect((await lookupCard(c.token)).state).toBe("ok");
    const db = await getDb();
    const rows = await db.select().from(emailSends);
    expect(rows.every((x) => !JSON.stringify(x).includes("nobody@fail.test"))).toBe(true);
  });

  it("a failed send can be retried, and the mock copy is labeled", async () => {
    process.env.E2E_TEST_HOOKS = "1";
    const c = await publishCard(cardBody(), "e6");
    expect((await sendInvite(c.token, { email: "x@fail.test" }, "e6", "http://x")).status).toBe("failed");
    // Retrying the same address is a new attempt, not a duplicate.
    const again = await sendInvite(c.token, { email: "x@fail.test" }, "e6", "http://x");
    expect(again.duplicate).toBe(false);
    delete process.env.E2E_TEST_HOOKS;
    await sendInvite(c.token, { email: "label@example.com" }, "e6", "http://x");
    const db = await getDb();
    const [m] = await db.select().from(mockMailbox).orderBy(desc(mockMailbox.createdAt)).limit(1);
    expect(m.text).toMatch(/^\[Local mock mailbox, not real email\]/);
    expect(m.html).toContain("not real email");
  });

  it("rejects multiple or invalid addresses", async () => {
    const c = await publishCard(cardBody(), "e4");
    await expect(sendInvite(c.token, { email: "a@x.com, b@y.com" }, "e4", "http://x")).rejects.toMatchObject({ code: "invalid_email" });
  });

  it("limits sends per card per day", async () => {
    const c = await publishCard(cardBody(), "e5");
    for (let i = 0; i < 5; i++) await sendInvite(c.token, { email: `p${i}@example.com` }, `e5-${i}`, "http://x");
    await expect(sendInvite(c.token, { email: "p9@example.com" }, "e5-9", "http://x")).rejects.toMatchObject({ status: 429 });
  });
});

describe("Brevo adapter (Req 20.2, 20.4)", () => {
  const msg = { toEmail: "a@example.com", subject: "s", html: "<p>h</p>", text: "t" };
  it("accepts only a 2xx response with a messageId", async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify({ messageId: "<id@brevo>" }), { status: 201 }));
    const r = await new BrevoEmailAdapter("key", ok as unknown as typeof fetch).send(msg);
    expect(r).toEqual({ status: "accepted", providerMessageId: "<id@brevo>" });
    const [, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.to).toEqual([{ email: "a@example.com" }]);
    expect((init.headers as Record<string, string>)["api-key"]).toBe("key");
  });
  it("treats rejection and timeout as failed", async () => {
    const bad = vi.fn(async () => new Response("{}", { status: 401 }));
    expect((await new BrevoEmailAdapter("k", bad as unknown as typeof fetch).send(msg)).status).toBe("failed");
    const hang = vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_, rej) => init.signal!.addEventListener("abort", () => rej(Object.assign(new Error("a"), { name: "AbortError" })))));
    const r = await new BrevoEmailAdapter("k", hang as unknown as typeof fetch, 50).send(msg);
    expect(r).toEqual({ status: "failed", failureCode: "brevo_timeout" });
  });
});
