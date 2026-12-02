import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { cards, mediaAssets, type CardRow, type MediaAssetRow } from "@/db/schema";
import { scareGainDb } from "../audio-rules";
import { now } from "../clock";
import { LIMITS, RATE_LIMITS } from "../config";
import { AppError } from "../errors";
import { enforce, HOUR } from "../ratelimit";
import { getTemplate, templateFor, themeOf, type TemplateEntry } from "../templates";
import { AUTO_FINAL_STYLE, AUTO_OVERLAY_STYLE } from "./defaults";
import { timedDurationMs } from "./duration";
import { isWellFormedToken, newCardToken, sha256 } from "./token";
import { parseMood, type Mood, type OccasionId, type PlayableCard, type PlayableClip, type Slot, type SlotChoice } from "./types";
import { spiritDefaults } from "./spirit";
import { parsePublishInput, type SlotInput } from "./validate";

interface ResolvedSlot {
  choice: SlotChoice;
  durationMs: number;
  hasAudio: boolean;
  integratedLufs: number | null;
  asset?: MediaAssetRow;
  /** Set when the slot is an Animated_Card Template. */
  card?: TemplateEntry & { kind: "card" };
}

/** Resolve a slot to verified durations: manifest or server-probed media only (Requirement 6.1). */
async function resolveSlot(slot: Slot, input: SlotInput, mood: Mood, theme?: string): Promise<ResolvedSlot> {
  const label = slot === "greeting" ? "greeting clip" : "jumpscare clip";
  if (input.kind === "template") {
    const t = getTemplate(input.templateId);
    if (!t) throw new AppError(400, "unknown_template", `The built-in ${label} is not available. Choose it again.`);
    if (t.mood !== mood) throw new AppError(400, "wrong_mood", `The built-in ${label} belongs to the other mood. Choose it again from this page.`);
    // A Template belongs to one occasion, so its ritual and look match the card (35.3, 41).
    if (theme && t.occasion !== theme) throw new AppError(400, "wrong_occasion", `The built-in ${label} belongs to another occasion. Choose the occasion again, then publish.`);
    const choice: SlotChoice = { kind: "template", templateId: t.id };
    if (t.kind === "card") {
      // Animated cards carry durations only: the letter, then (Dread) the burn and the scare (36.2, 36.5).
      const ms = slot === "greeting" ? t.card.durationMs : t.card.transitionMs;
      return { choice, durationMs: ms, hasAudio: false, integratedLufs: null, card: t };
    }
    const c = slot === "greeting" ? t.greeting : t.scare;
    if (!c) throw new AppError(400, "unknown_template", `The built-in ${label} is not available. Choose it again.`);
    return { choice, durationMs: c.durationMs, hasAudio: c.hasAudio, integratedLufs: c.integratedLufs };
  }
  const db = await getDb();
  const [asset] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, input.mediaAssetId)).limit(1);
  if (!asset || asset.uploadSecretHash !== sha256(input.secret) || asset.slot !== slot) {
    throw new AppError(400, "unknown_upload", `We could not find your uploaded ${label}. Upload it again.`);
  }
  if (asset.cardId) throw new AppError(409, "upload_used", `This uploaded ${label} already belongs to a published card. Upload it again for a new card.`);
  if (asset.status !== "safe" || asset.durationMs === null || !asset.processedPathname) {
    const msg = asset.status === "rejected" ? `Your uploaded ${label} was rejected. Upload a different file.` : `Your uploaded ${label} is still processing. Wait until it shows Ready.`;
    throw new AppError(409, "upload_not_ready", msg);
  }
  return { choice: { kind: "upload", mediaAssetId: asset.id }, durationMs: asset.durationMs, hasAudio: asset.hasAudio, integratedLufs: asset.integratedLufs, asset };
}

export function durationError(totalMs: number): AppError | null {
  if (totalMs <= LIMITS.maxTimedDurationMs) return null;
  const over = (totalMs - LIMITS.maxTimedDurationMs) / 1000;
  return new AppError(
    400,
    "too_long",
    `Your clips run ${(totalMs / 1000).toFixed(1)} seconds, which is ${over.toFixed(1)} seconds over the ${LIMITS.maxTimedDurationMs / 1000}-second limit. Choose a shorter clip.`,
    { timedDurationMs: totalMs, overByMs: totalMs - LIMITS.maxTimedDurationMs },
  );
}

/**
 * Publish (Requirement 6, 7.1). Durations are recomputed on the server; any
 * client-sent duration is ignored. Retries with the same publishRequestId
 * return the same card instead of creating a second one.
 */
export async function publishCard(body: unknown, client: string): Promise<{ token: string; expiryAt: string; reused: boolean }> {
  const input = parsePublishInput(body, { overlay: AUTO_OVERLAY_STYLE, final: AUTO_FINAL_STYLE });
  const db = await getDb();
  const [existing] = await db.select().from(cards).where(eq(cards.publishRequestId, input.publishRequestId)).limit(1);
  if (existing) return { token: existing.token, expiryAt: existing.expiryAt.toISOString(), reused: true };

  await enforce("publish", client, RATE_LIMITS.publishPerClientPerHour, HOUR, "cards published");
  const greeting = await resolveSlot("greeting", input.greeting, input.mood, themeOf(input.occasion));
  // Wish cards have no jumpscare, so their timed playback is the greeting alone (31.5).
  const scare = input.scare ? await resolveSlot("scare", input.scare, input.mood, themeOf(input.occasion)) : null;
  // An Animated_Card is one piece: a Dread card uses the same card for both parts (35.3).
  const cardT = greeting.card ?? scare?.card;
  if (cardT && (greeting.card?.id !== cardT.id || (scare && scare.card?.id !== cardT.id))) {
    throw new AppError(400, "card_mix", "An animated card cannot be mixed with uploaded clips. Keep the card, or upload your own clips for every part.");
  }
  // One formula for the server, the Creator meter and check:templates, including the ritual (41.18).
  const total = timedDurationMs({ mood: input.mood, occasion: input.occasion, greetingMs: greeting.durationMs, scareMs: scare?.durationMs ?? 0, kind: cardT ? "card" : "video" });
  const err = durationError(total);
  if (err) throw err;

  const publishedAt = now();
  const expiryAt = new Date(publishedAt.getTime() + LIMITS.cardLifetimeMs);
  const token = newCardToken();
  const gain = scare ? scareGainDb(greeting, scare) : 0;
  // Dread cards always store a challenge; anonymous cards never fall back to a sender name (45, 19.4).
  const spirit = input.mood === "dread" ? spiritDefaults(input.anonymous ? "" : input.senderName, input.spiritWord, input.spiritClue) : null;

  const result = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(cards)
      .values({
        token,
        publishRequestId: input.publishRequestId,
        recipientName: input.recipientName,
        occasion: input.occasion,
        customOccasion: input.customOccasion || null,
        openingText: input.openingText,
        finalMessage: input.finalMessage,
        senderDisplayName: input.anonymous ? null : input.senderName,
        isAnonymous: input.anonymous,
        mood: input.mood,
        spiritWord: spirit?.word ?? null,
        spiritClue: spirit?.clue ?? null,
        greetingSlot: greeting.choice,
        scareSlot: scare?.choice ?? null,
        overlayTextStyle: input.overlayStyle,
        finalMessageStyle: input.finalStyle,
        scareGainDb: gain,
        timedDurationMs: total,
        status: "published",
        publishedAt,
        expiryAt,
      })
      .onConflictDoNothing({ target: cards.publishRequestId })
      .returning();
    if (!row) return null;
    for (const r of [greeting, scare]) {
      if (!r?.asset) continue;
      const claimed = await tx
        .update(mediaAssets)
        .set({ cardId: row.id })
        .where(and(eq(mediaAssets.id, r.asset.id), isNull(mediaAssets.cardId), eq(mediaAssets.status, "safe")))
        .returning({ id: mediaAssets.id });
      if (claimed.length !== 1) throw new AppError(409, "upload_used", "One of your uploads was just used by another card. Upload it again.");
    }
    return row;
  });
  if (!result) {
    // A concurrent duplicate request won the race; return its card.
    const [winner] = await db.select().from(cards).where(eq(cards.publishRequestId, input.publishRequestId)).limit(1);
    if (!winner) throw new AppError(500, "publish_failed", "Publishing failed. Try again.");
    return { token: winner.token, expiryAt: winner.expiryAt.toISOString(), reused: true };
  }
  return { token: result.token, expiryAt: result.expiryAt.toISOString(), reused: false };
}

export type CardLookup = { state: "ok"; card: CardRow } | { state: "expired" } | { state: "not_found" };

/** Read-only lookup. Never mutates the card, so link scanners cannot consume it (8.9). */
export async function lookupCard(token: string): Promise<CardLookup> {
  if (!isWellFormedToken(token)) return { state: "not_found" };
  const db = await getDb();
  const [card] = await db.select().from(cards).where(eq(cards.token, token)).limit(1);
  if (!card) return { state: "not_found" };
  // Expiry is enforced on every read, independent of cleanup (16.2).
  if (card.status !== "published" || now().getTime() >= card.expiryAt.getTime()) return { state: "expired" };
  return { state: "ok", card };
}

/**
 * The Template a stored slot names. Older rows may name a Template that was removed or renamed
 * (anniversary, birthday, congrats): they use the current Template of their occasion and mood, so reading never throws.
 */
function slotTemplate(choice: SlotChoice | null, occasion: OccasionId, mood: Mood): TemplateEntry | undefined {
  if (choice?.kind !== "template") return undefined;
  const t = getTemplate(choice.templateId);
  if (t) return t;
  try {
    return templateFor(occasion, mood);
  } catch {
    return undefined;
  }
}

/**
 * A playable clip for a slot. A Template whose kind no longer matches the card (an old video Template that
 * is now an Animated_Card) falls back to the media route, which answers 404: the Player shows its English
 * error with Continue and Read the message instead of crashing.
 */
async function clipFor(token: string, slot: Slot, choice: SlotChoice | null, t: TemplateEntry | undefined, kind: PlayableCard["kind"]): Promise<PlayableClip> {
  if (choice?.kind === "template" && t) {
    if (t.kind === "card" && kind === "card") return { src: "", durationMs: slot === "greeting" ? t.card.durationMs : t.card.transitionMs, hasAudio: false, integratedLufs: null };
    const c = t.kind === "video" && kind === "video" ? (slot === "greeting" ? t.greeting : t.scare) : undefined;
    if (c) return { src: c.src, durationMs: c.durationMs, hasAudio: c.hasAudio, integratedLufs: c.integratedLufs };
  }
  if (choice?.kind === "upload") {
    const db = await getDb();
    const [a] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, choice.mediaAssetId)).limit(1);
    if (a) return { src: `/api/cards/${token}/media/${slot}`, durationMs: a.durationMs ?? 0, hasAudio: a.hasAudio, integratedLufs: a.integratedLufs };
  }
  return { src: `/api/cards/${token}/media/${slot}`, durationMs: 0, hasAudio: false, integratedLufs: null };
}

export async function toPlayable(card: CardRow): Promise<PlayableCard> {
  const mood = parseMood(card.mood);
  // Rows from removed occasions (congrats, custom, anniversary, birthday) play in the Halloween look.
  const occasion: OccasionId = themeOf(card.occasion ?? "");
  const g = slotTemplate(card.greetingSlot, occasion, mood);
  const kind: PlayableCard["kind"] = g?.kind === "card" ? "card" : "video";
  return {
    mood,
    theme: themeOf(occasion),
    kind,
    cardTheme: g?.kind === "card" ? g.card.theme : null,
    recipientName: card.recipientName ?? "",
    openingText: card.openingText ?? "",
    finalMessage: card.finalMessage ?? "",
    senderName: card.isAnonymous ? null : card.senderDisplayName,
    overlayStyle: card.overlayTextStyle ?? AUTO_OVERLAY_STYLE,
    finalStyle: card.finalMessageStyle ?? AUTO_FINAL_STYLE,
    greeting: await clipFor(card.token, "greeting", card.greetingSlot, g, kind),
    scare: mood === "wish" ? null : await clipFor(card.token, "scare", card.scareSlot, slotTemplate(card.scareSlot, occasion, mood), kind),
    scareGainDb: card.scareGainDb ?? 0,
    // Rows from before the spirit board get the default rule, so every Dread card has a board (45).
    spirit: mood === "wish" ? null : spiritDefaults(card.isAnonymous ? "" : card.senderDisplayName, card.spiritWord, card.spiritClue),
  };
}
