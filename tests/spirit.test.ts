import { describe, expect, it } from "vitest";
import { AUTO_FINAL_STYLE, AUTO_OVERLAY_STYLE } from "@/lib/cards/defaults";
import { lookupCard, publishCard, toPlayable } from "@/lib/cards/service";
import { normalizeSpiritWord, spiritDefaults } from "@/lib/cards/spirit";
import { parsePublishInput } from "@/lib/cards/validate";
import { SPIRIT } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { demoCard } from "@/lib/demo";
import { sampleCard } from "@/lib/sample-card";
import { cardBody, wishTemplateSlot, withTempStorage } from "./helpers";

withTempStorage();
const styles = { overlay: AUTO_OVERLAY_STYLE, final: AUTO_FINAL_STYLE };

function fieldErrors(body: unknown): Record<string, string> {
  try {
    parsePublishInput(body, styles);
  } catch (e) {
    if (e instanceof AppError) return (e.extra as { fields: Record<string, string> }).fields;
    throw e;
  }
  return {};
}

describe("normalizeSpiritWord (Req 45)", () => {
  it("strips diacritics, including the Vietnamese D with stroke", () => {
    expect(normalizeSpiritWord("Đạt")).toBe("DAT");
    expect(normalizeSpiritWord("đạt")).toBe("DAT");
    expect(normalizeSpiritWord("Lê Thị Hoa")).toBe("LETHIHOA");
    expect(normalizeSpiritWord("  José-María ")).toBe("JOSEMARIA");
  });
  it("keeps only A to Z", () => {
    expect(normalizeSpiritWord("k1r0!")).toBe("KR");
    expect(normalizeSpiritWord(42)).toBe("");
  });
});

describe("spiritDefaults (Req 45)", () => {
  it("keeps a valid word and clue", () => {
    expect(spiritDefaults("Alex", "kiro", " Who? ")).toEqual({ word: "KIRO", clue: "Who?" });
  });
  it("uses the sender name with the sender clue when the word is blank", () => {
    expect(spiritDefaults("Lê Thị Hoa", "", "")).toEqual({ word: "LETHIHOA", clue: SPIRIT.clueFromSender });
  });
  it("falls back to BOO with the generic clue when the name is too short or too long", () => {
    expect(spiritDefaults("Al", "", "")).toEqual({ word: "BOO", clue: SPIRIT.clueDefault });
    expect(spiritDefaults("Bartholomew Montgomery", "", "")).toEqual({ word: "BOO", clue: SPIRIT.clueDefault });
    expect(spiritDefaults(null, "", "")).toEqual({ word: "BOO", clue: SPIRIT.clueDefault });
  });
  it("cuts the clue to the limit", () => {
    expect(spiritDefaults(null, "BOO", "x".repeat(200)).clue).toHaveLength(SPIRIT.clueMaxChars);
  });
});

describe("publish validation (Req 45)", () => {
  it("accepts an optional word and clue on a Dread card", () => {
    const input = parsePublishInput(cardBody({ spiritWord: "Đạt", spiritClue: "Who sent this?" }), styles);
    expect([input.spiritWord, input.spiritClue]).toEqual(["DAT", "Who sent this?"]);
    const blank = parsePublishInput(cardBody(), styles);
    expect([blank.spiritWord, blank.spiritClue]).toEqual(["", ""]);
  });
  it("rejects a word outside 3 to 12 letters and a long clue in English", () => {
    expect(fieldErrors(cardBody({ spiritWord: "Al" })).spiritWord).toBe("The secret word needs 3 to 12 letters (A to Z).");
    expect(fieldErrors(cardBody({ spiritWord: "ABCDEFGHIJKLM" })).spiritWord).toBe("The secret word needs 3 to 12 letters (A to Z).");
    expect(fieldErrors(cardBody({ spiritWord: "123" })).spiritWord).toBe("The secret word needs 3 to 12 letters (A to Z).");
    expect(fieldErrors(cardBody({ spiritClue: "x".repeat(81) })).spiritClue).toBe("The clue must be 80 characters or fewer.");
    expect(fieldErrors(cardBody({ spiritClue: "x".repeat(80) })).spiritClue).toBeUndefined();
  });
  it("rejects a word or clue on a Wish card", () => {
    const wish = { mood: "wish", greeting: wishTemplateSlot, scare: null };
    expect(fieldErrors(cardBody({ ...wish, spiritWord: "KIRO" })).spiritWord).toMatch(/A Wish card has no spirit board/);
    expect(fieldErrors(cardBody({ ...wish, spiritClue: "Hi" })).spiritWord).toMatch(/A Wish card has no spirit board/);
    expect(fieldErrors(cardBody({ ...wish, spiritWord: "" }))).toEqual({});
  });
});

describe("stored and playable spirit (Req 45)", () => {
  async function playable(body: Record<string, unknown>) {
    const r = await publishCard(cardBody(body), "spirit-client");
    const l = await lookupCard(r.token);
    if (l.state !== "ok") throw new Error("card not found");
    return { row: l.card, card: await toPlayable(l.card) };
  }
  it("stores the given word and clue", async () => {
    const { row, card } = await playable({ spiritWord: "kiro", spiritClue: "Our spirit." });
    expect([row.spiritWord, row.spiritClue]).toEqual(["KIRO", "Our spirit."]);
    expect(card.spirit).toEqual({ word: "KIRO", clue: "Our spirit." });
  });
  it("applies the default rule, never using the name of an anonymous sender", async () => {
    expect((await playable({ senderName: "Alex" })).card.spirit).toEqual({ word: "ALEX", clue: SPIRIT.clueFromSender });
    expect((await playable({ senderName: "Alex", anonymous: true })).card.spirit).toEqual({ word: "BOO", clue: SPIRIT.clueDefault });
  });
  it("is null for Wish cards", async () => {
    const { row, card } = await playable({ mood: "wish", greeting: wishTemplateSlot, scare: null });
    expect([row.spiritWord, row.spiritClue]).toEqual([null, null]);
    expect(card.spirit).toBeNull();
  });
});

describe("demo and sample cards (Req 44, 45)", () => {
  it("the judges spell KIRO", () => {
    expect(demoCard().spirit).toEqual({ word: "KIRO", clue: "Spell the name of the spirit who helped build this." });
  });
  it("Dread samples follow the default rule, Wish samples have none", () => {
    expect(sampleCard("halloween", "dread", { recipientName: "Sam", senderName: "Alex" }).spirit).toEqual({ word: "ALEX", clue: SPIRIT.clueFromSender });
    expect(sampleCard("halloween", "wish", { recipientName: "Sam", senderName: "Alex" }).spirit).toBeNull();
  });
});
