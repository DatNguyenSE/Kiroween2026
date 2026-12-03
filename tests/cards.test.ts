import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { cards, mediaAssets } from "@/db/schema";
import { lookupCard, publishCard, toPlayable } from "@/lib/cards/service";
import { isWellFormedToken, newCardToken } from "@/lib/cards/token";
import { LIMITS, RITUAL } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { cardBody, setClock, templateSlot, uploadFixture, wishTemplateSlot, withTempStorage } from "./helpers";

const store = withTempStorage();
afterEach(() => setClock(null));

async function expectAppError(p: Promise<unknown>, code: string): Promise<AppError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).code).toBe(code);
    return e as AppError;
  }
  throw new Error(`expected ${code}`);
}

describe("tokens (Req 15.1)", () => {
  it("are 128-bit, URL-safe and unique", () => {
    const set = new Set(Array.from({ length: 2000 }, newCardToken));
    expect(set.size).toBe(2000);
    for (const t of set) expect(isWellFormedToken(t)).toBe(true);
  });
});

describe("moods (Req 31.5, 31.6, 32.3)", () => {
  it("a Wish card stores no jumpscare and times the greeting alone", async () => {
    const { templateFor } = await import("@/lib/templates");
    const r = await publishCard(cardBody({ mood: "wish", greeting: wishTemplateSlot, scare: undefined }), "m1");
    const l = await lookupCard(r.token);
    if (l.state !== "ok") throw new Error("card not found");
    expect(l.card.mood).toBe("wish");
    expect(l.card.scareSlot).toBeNull();
    const wt = templateFor("halloween", "wish");
    // The letter plus the ritual's reward (41.18).
    expect(l.card.timedDurationMs).toBe(wt.kind === "card" ? wt.card.durationMs + RITUAL.rewardMs : -1);
    const p = await toPlayable(l.card);
    expect(p.mood).toBe("wish");
    expect(p.scare).toBeNull();
  });
  it("a Wish card that carries a jumpscare is refused", async () => {
    const e = await expectAppError(publishCard(cardBody({ mood: "wish", greeting: wishTemplateSlot }), "m1"), "invalid_input");
    expect((e.extra as { fields: Record<string, string> }).fields.scare).toMatch(/Wish card has no jumpscare/);
  });
  it("a Dread card still needs its jumpscare", async () => {
    await expectAppError(publishCard(cardBody({ mood: "dread", scare: undefined }), "m1"), "invalid_input");
  });
  it("a body with no mood is a Dread card, as before moods existed", async () => {
    const r = await publishCard(cardBody(), "m1");
    const l = await lookupCard(r.token);
    if (l.state !== "ok") throw new Error("card not found");
    expect(l.card.mood).toBe("dread");
  });
});

describe("occasion templates (Req 35, 36)", () => {
  const card = { kind: "template", templateId: "christmas-dread" };
  it("a Dread animated card times the letter, the fake-out and the scare, and plays as a card", async () => {
    const r = await publishCard(cardBody({ occasion: "christmas", greeting: card, scare: card }), "t1");
    const l = await lookupCard(r.token);
    if (l.state !== "ok") throw new Error("card not found");
    expect(l.card.timedDurationMs).toBe(6000 + RITUAL.fakeoutMs + 6000);
    const p = await toPlayable(l.card);
    expect(p).toMatchObject({ kind: "card", cardTheme: "christmas", theme: "christmas" });
    expect(p.greeting.src).toBe("");
  });
  it("the Halloween Dread Template is an animated card with the knock ritual's fake-out", async () => {
    const h = { kind: "template", templateId: "halloween-dread" };
    const r = await publishCard(cardBody({ occasion: "halloween", greeting: h, scare: h }), "t1");
    const l = await lookupCard(r.token);
    if (l.state !== "ok") throw new Error("card not found");
    expect(l.card.timedDurationMs).toBe(6000 + RITUAL.fakeoutMs + 6000);
    expect(await toPlayable(l.card)).toMatchObject({ kind: "card", cardTheme: "halloween", theme: "halloween", scare: { durationMs: 6000 } });
  });
  it("a Dread video card (uploaded clips) adds the fake-out and the cut to the pair", async () => {
    const g = await uploadFixture(store, "greeting", "short-greeting.webm", "video-pair");
    const s = await uploadFixture(store, "scare", "loud-scare.mp4", "video-pair");
    const r = await publishCard(cardBody({ greeting: { kind: "upload", mediaAssetId: g.assetId, secret: g.secret }, scare: { kind: "upload", mediaAssetId: s.assetId, secret: s.secret } }), "t1");
    const l = await lookupCard(r.token);
    if (l.state !== "ok") throw new Error("card not found");
    expect(l.card.timedDurationMs).toBe(g.status.durationMs! + RITUAL.fakeoutMs + s.status.durationMs! + LIMITS.transitionAddedMs);
    expect((await toPlayable(l.card)).kind).toBe("video");
  });
  it("cards naming removed templates still read (old rows)", async () => {
    const db = await getDb();
    for (const [occasion, templateId] of [["anniversary", "anniversary-dread"], ["congrats", "congrats-dread"], ["custom", "congrats-dread"]]) {
      const r = await publishCard(cardBody(), "t1");
      const gone = { kind: "template" as const, templateId };
      await db.update(cards).set({ occasion, greetingSlot: gone, scareSlot: gone }).where(eq(cards.token, r.token));
      const l = await lookupCard(r.token);
      if (l.state !== "ok") throw new Error("card not found");
      // Removed occasions fall back to the Halloween look and its current Template.
      const p = await toPlayable(l.card);
      expect(p).toMatchObject({ kind: "card", theme: "halloween", cardTheme: "halloween" });
      expect(p.greeting.src).toBe("");
    }
  });
  it("an old Congrats Wish row still opens in the Halloween look", async () => {
    const r = await publishCard(cardBody({ mood: "wish", greeting: wishTemplateSlot, scare: undefined }), "t1");
    const db = await getDb();
    await db.update(cards).set({ occasion: "congrats", greetingSlot: { kind: "template", templateId: "congrats-wish" } }).where(eq(cards.token, r.token));
    const l = await lookupCard(r.token);
    if (l.state !== "ok") throw new Error("card not found");
    expect(await toPlayable(l.card)).toMatchObject({ mood: "wish", kind: "card", theme: "halloween", scare: null });
  });
  it("an old card whose video Template became an animated card does not throw", async () => {
    const up = await uploadFixture(store, "greeting", "short-greeting.webm", "old-video");
    const sc = await uploadFixture(store, "scare", "loud-scare.mp4", "old-video");
    const r = await publishCard(cardBody({ greeting: { kind: "upload", mediaAssetId: up.assetId, secret: up.secret }, scare: { kind: "upload", mediaAssetId: sc.assetId, secret: sc.secret } }), "t1");
    const db = await getDb();
    await db.update(cards).set({ scareSlot: { kind: "template", templateId: "halloween-dread" } }).where(eq(cards.token, r.token));
    const l = await lookupCard(r.token);
    if (l.state !== "ok") throw new Error("card not found");
    // The scare cannot play inside a video card: it points at the media route, and the Player shows its error.
    const p = await toPlayable(l.card);
    expect(p.kind).toBe("video");
    expect(p.scare!.src).toBe(`/api/cards/${r.token}/media/scare`);
  });
  it("an animated card cannot be mixed with an uploaded clip", async () => {
    const up = await uploadFixture(store, "scare", "loud-scare.mp4");
    await expectAppError(publishCard(cardBody({ occasion: "christmas", greeting: card, scare: { kind: "upload", mediaAssetId: up.assetId, secret: up.secret } }), "t1"), "card_mix");
  });
  it("a Template of the other mood is refused", async () => {
    await expectAppError(publishCard(cardBody({ greeting: { kind: "template", templateId: "christmas-wish" } }), "t1"), "wrong_mood");
  });
  it("a stale client that sends a removed occasion gets a Halloween card", async () => {
    for (const occasion of ["custom", "congrats", undefined]) {
      const r = await publishCard(cardBody({ occasion, customOccasion: "first marathon" }), "t1");
      const l = await lookupCard(r.token);
      if (l.state !== "ok") throw new Error("card not found");
      expect(l.card.occasion).toBe("halloween");
      expect(l.card.customOccasion).toBeNull();
      expect((await toPlayable(l.card)).theme).toBe("halloween");
    }
  });
  it("a Template of a removed occasion is refused at publish", async () => {
    const gone = { kind: "template", templateId: "congrats-dread" };
    await expectAppError(publishCard(cardBody({ greeting: gone, scare: gone }), "t1"), "unknown_template");
  });
});
describe("publishing (Req 6, 7)", () => {
  it("publishes a template card that expires exactly 7 days later", async () => {
    setClock("2026-11-01T10:00:00.000Z");
    const r = await publishCard(cardBody(), "c1");
    expect(r.expiryAt).toBe("2026-11-08T10:00:00.000Z");
    const l = await lookupCard(r.token);
    expect(l.state).toBe("ok");
  });

  it("keeps names and messages out of the link", async () => {
    const r = await publishCard(cardBody({ recipientName: "Zelda Secret", finalMessage: "hidden words" }), "c1");
    expect(r.token).not.toMatch(/Zelda|hidden/i);
  });

  it("is idempotent for a repeated publish request", async () => {
    const body = cardBody();
    const a = await publishCard(body, "c1");
    const b = await publishCard(body, "c1");
    expect(b.token).toBe(a.token);
    expect(b.reused).toBe(true);
  });

  it("ignores any client duration and rejects pairs over 30 s from verified media", async () => {
    const up = await uploadFixture(store, "greeting", "long-greeting.mp4", "too-long");
    const sc = await uploadFixture(store, "scare", "loud-scare.mp4", "too-long");
    expect(up.status.status).toBe("safe");
    const body = cardBody({ greeting: { kind: "upload", mediaAssetId: up.assetId, secret: up.secret }, scare: { kind: "upload", mediaAssetId: sc.assetId, secret: sc.secret }, timedDurationMs: 1000 });
    const e = await expectAppError(publishCard(body, "c1"), "too_long");
    expect(e.message).toMatch(/seconds over the 30-second limit/);
    const db = await getDb();
    expect(await db.select().from(cards).where(eq(cards.publishRequestId, body.publishRequestId))).toHaveLength(0);
  });

  it("rejects an upload that is not safe yet", async () => {
    const { signUpload } = await import("@/lib/uploads/service");
    const s = await signUpload({ slot: "scare", mime: "video/mp4", bytes: 1000 }, "c1");
    await expectAppError(publishCard(cardBody({ scare: { kind: "upload", mediaAssetId: s.assetId, secret: s.secret } }), "c1"), "upload_not_ready");
  });

  it("rejects an upload with the wrong secret", async () => {
    const up = await uploadFixture(store, "scare", "loud-scare.mp4");
    await expectAppError(publishCard(cardBody({ scare: { kind: "upload", mediaAssetId: up.assetId, secret: "nope" } }), "c1"), "unknown_upload");
  });

  it("publishes Template/Template and Upload/Upload; the animated card refuses a mix with uploads", async () => {
    // Every Template is an Animated_Card now (Christmas and Halloween only), so only the two pure pairs publish.
    const combos: Array<[boolean, boolean]> = [[false, false], [false, true], [true, false], [true, true]];
    for (const [gUp, sUp] of combos) {
      const g = gUp ? await uploadFixture(store, "greeting", "short-greeting.webm", "combo") : null;
      const s = sUp ? await uploadFixture(store, "scare", "loud-scare.mp4", "combo") : null;
      const body = cardBody({
        greeting: g ? { kind: "upload", mediaAssetId: g.assetId, secret: g.secret } : templateSlot,
        scare: s ? { kind: "upload", mediaAssetId: s.assetId, secret: s.secret } : templateSlot,
      });
      if (gUp !== sUp) {
        await expectAppError(publishCard(body, "combo"), "card_mix");
        continue;
      }
      const r = await publishCard(body, "combo");
      const l = await lookupCard(r.token);
      if (l.state !== "ok") throw new Error("not ok");
      const p = await toPlayable(l.card);
      expect(p.kind).toBe(gUp ? "video" : "card");
      expect(p.greeting.src).toBe(gUp ? `/api/cards/${r.token}/media/greeting` : "");
      expect(p.scare!.src).toBe(sUp ? `/api/cards/${r.token}/media/scare` : "");
      expect(p.scareGainDb).toBeLessThanOrEqual(0);
    }
  });
  it("an upload cannot be attached to two cards", async () => {
    const g1 = await uploadFixture(store, "greeting", "short-greeting.webm", "twice");
    const g2 = await uploadFixture(store, "greeting", "short-greeting.webm", "twice");
    const up = await uploadFixture(store, "scare", "loud-scare.mp4", "twice");
    const slot = { kind: "upload", mediaAssetId: up.assetId, secret: up.secret };
    await publishCard(cardBody({ greeting: { kind: "upload", mediaAssetId: g1.assetId, secret: g1.secret }, scare: slot }), "c1");
    await expectAppError(publishCard(cardBody({ greeting: { kind: "upload", mediaAssetId: g2.assetId, secret: g2.secret }, scare: slot }), "c1"), "upload_used");
  });
  it("validates required fields with English messages", async () => {
    const e = await expectAppError(publishCard(cardBody({ recipientName: " ", finalMessage: "" }), "c1"), "invalid_input");
    expect((e.extra.fields as Record<string, string>).recipientName).toMatch(/Enter/);
  });

  it("anonymous cards never expose the sender", async () => {
    const r = await publishCard(cardBody({ anonymous: true, senderName: "Secret Sender" }), "c1");
    const l = await lookupCard(r.token);
    if (l.state !== "ok") throw new Error("not ok");
    expect(l.card.senderDisplayName).toBeNull();
    expect((await toPlayable(l.card)).senderName).toBeNull();
  });
});

describe("lookup (Req 8.9, 15.6, 16.2)", () => {
  it("treats malformed and unknown tokens the same", async () => {
    expect(await lookupCard("abc")).toEqual({ state: "not_found" });
    expect(await lookupCard(newCardToken())).toEqual({ state: "not_found" });
  });

  it("reading never changes the card", async () => {
    const r = await publishCard(cardBody(), "c1");
    const db = await getDb();
    const before = (await db.select().from(cards).where(eq(cards.token, r.token)))[0];
    for (let i = 0; i < 5; i++) await lookupCard(r.token);
    const after = (await db.select().from(cards).where(eq(cards.token, r.token)))[0];
    expect(after).toEqual(before);
  });

  it("expires at exactly publish + 7 days, before any cleanup", async () => {
    setClock("2026-11-01T10:00:00.000Z");
    const r = await publishCard(cardBody(), "c1");
    setClock("2026-11-08T09:59:59.999Z");
    expect((await lookupCard(r.token)).state).toBe("ok");
    setClock("2026-11-08T10:00:00.000Z");
    expect((await lookupCard(r.token)).state).toBe("expired");
  });

  it("uploaded media rows are attached to the published card", async () => {
    const g = await uploadFixture(store, "greeting", "short-greeting.webm", "attach");
    const up = await uploadFixture(store, "scare", "loud-scare.mp4", "attach");
    const r = await publishCard(cardBody({ greeting: { kind: "upload", mediaAssetId: g.assetId, secret: g.secret }, scare: { kind: "upload", mediaAssetId: up.assetId, secret: up.secret } }), "c1");
    const db = await getDb();
    const [card] = await db.select().from(cards).where(eq(cards.token, r.token));
    for (const id of [g.assetId, up.assetId]) {
      const [asset] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, id));
      expect(asset.cardId).toBe(card.id);
    }
  });
});
