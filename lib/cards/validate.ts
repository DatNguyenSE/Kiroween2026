import { SPIRIT, TEXT_LIMITS } from "../config";
import { isSpiritWord, normalizeSpiritWord } from "./spirit";
import { AppError } from "../errors";
import { SIZE_RANGE } from "./defaults";
import { FONT_PRESETS, OCCASIONS, parseMood, type Mood, type OccasionId, type TextStyle } from "./types";
import { clampCenter } from "../layout";

export type SlotInput = { kind: "template"; templateId: string } | { kind: "upload"; mediaAssetId: string; secret: string };

export interface PublishInput {
  publishRequestId: string;
  mood: Mood;
  recipientName: string;
  occasion: OccasionId;
  customOccasion: string;
  openingText: string;
  finalMessage: string;
  senderName: string;
  anonymous: boolean;
  greeting: SlotInput;
  /** Null for Wish cards (31.6). */
  scare: SlotInput | null;
  overlayStyle: TextStyle;
  finalStyle: TextStyle;
  /** Dread only (45): the normalized secret word, or "" for the default. Always "" for Wish. */
  spiritWord: string;
  /** Dread only (45): the clue, or "" for the default. Always "" for Wish. */
  spiritClue: string;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const clean = (v: unknown) => str(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

function field(errors: Record<string, string>, name: string, label: string, value: string, max: number, required: boolean) {
  if (required && !value) errors[name] = `Enter ${label}.`;
  else if (value.length > max) errors[name] = `${label[0].toUpperCase()}${label.slice(1)} must be ${max} characters or fewer.`;
}

function parseSlot(v: unknown, slot: string): SlotInput | null {
  const o = (v ?? {}) as Record<string, unknown>;
  if (o.kind === "template" && typeof o.templateId === "string") return { kind: "template", templateId: o.templateId };
  if (o.kind === "upload" && typeof o.mediaAssetId === "string" && typeof o.secret === "string" && /^[0-9a-f-]{36}$/.test(o.mediaAssetId)) {
    return { kind: "upload", mediaAssetId: o.mediaAssetId, secret: o.secret.slice(0, 64) };
  }
  void slot;
  return null;
}

export function parseStyle(v: unknown, fallback: TextStyle): TextStyle {
  const o = (v ?? {}) as Record<string, unknown>;
  const font = FONT_PRESETS.some((f) => f.id === o.font) ? (o.font as TextStyle["font"]) : fallback.font;
  const size = typeof o.size === "number" && Number.isFinite(o.size) ? Math.min(SIZE_RANGE.max, Math.max(SIZE_RANGE.min, o.size)) : fallback.size;
  const color = typeof o.color === "string" && /^#[0-9a-fA-F]{6}$/.test(o.color) ? o.color.toLowerCase() : fallback.color;
  const x = typeof o.x === "number" ? o.x : fallback.x;
  const y = typeof o.y === "number" ? o.y : fallback.y;
  // Server keeps the center inside the frame; the client clamps with the measured box.
  const c = clampCenter(x, y, { w: 0, h: 0 });
  return { font, size: Math.round(size * 10000) / 10000, color, x: c.x, y: c.y };
}

/** Validate the publish body at the trust boundary. All messages are English. */
export function parsePublishInput(body: unknown, fallbackStyles: { overlay: TextStyle; final: TextStyle }): PublishInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const recipientName = clean(b.recipientName);
  const occasion = (OCCASIONS.some((o) => o.id === b.occasion) ? b.occasion : "custom") as OccasionId;
  const customOccasion = clean(b.customOccasion);
  const openingText = clean(b.openingText);
  const finalMessage = str(b.finalMessage).replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  const anonymous = b.anonymous === true;
  const senderName = anonymous ? "" : clean(b.senderName);
  field(errors, "recipientName", "the recipient's name", recipientName, TEXT_LIMITS.recipientName, true);
  field(errors, "openingText", "the opening text", openingText, TEXT_LIMITS.openingText, true);
  field(errors, "finalMessage", "the final message", finalMessage, TEXT_LIMITS.finalMessage, true);
  field(errors, "senderName", "your name", senderName, TEXT_LIMITS.senderName, false);
  if (occasion === "custom") field(errors, "customOccasion", "the occasion", customOccasion, TEXT_LIMITS.customOccasion, false);
  // Older clients send no mood; their cards always had a jumpscare.
  const mood = parseMood(b.mood);
  const greeting = parseSlot(b.greeting, "greeting");
  const scare = parseSlot(b.scare, "scare");
  if (!greeting) errors.greeting = "Choose a greeting clip.";
  if (mood === "dread" && !scare) errors.scare = "Choose a jumpscare clip.";
  if (mood === "wish" && b.scare != null) errors.scare = "A Wish card has no jumpscare. Remove the jumpscare clip, or start a Dread card from the home page.";
  // The spirit board challenge (45): Dread only, both optional; blank means the default rule.
  const rawWord = clean(b.spiritWord);
  const spiritClue = clean(b.spiritClue).replace(/\s+/g, " ");
  const spiritWord = normalizeSpiritWord(rawWord);
  if (mood === "wish") {
    if (rawWord || spiritClue) errors.spiritWord = "A Wish card has no spirit board. Remove the secret word and clue, or start a Dread card from the home page.";
  } else {
    if (rawWord && (!isSpiritWord(spiritWord) || rawWord.length > 64)) errors.spiritWord = `The secret word needs ${SPIRIT.wordMinLetters} to ${SPIRIT.wordMaxLetters} letters (A to Z).`;
    if (spiritClue.length > SPIRIT.clueMaxChars) errors.spiritClue = `The clue must be ${SPIRIT.clueMaxChars} characters or fewer.`;
  }
  const publishRequestId = str(b.publishRequestId);
  if (!/^[A-Za-z0-9_-]{22,64}$/.test(publishRequestId)) errors.publishRequestId = "Reload the page and try again.";
  if (Object.keys(errors).length) {
    throw new AppError(400, "invalid_input", "Some fields need attention before you can publish.", { fields: errors });
  }
  return {
    publishRequestId,
    mood,
    recipientName,
    occasion,
    customOccasion: occasion === "custom" ? customOccasion : "",
    openingText,
    finalMessage,
    senderName,
    anonymous: anonymous || !senderName,
    greeting: greeting!,
    scare: mood === "dread" ? scare! : null,
    overlayStyle: parseStyle(b.overlayStyle, fallbackStyles.overlay),
    finalStyle: parseStyle(b.finalStyle, fallbackStyles.final),
    spiritWord: mood === "dread" ? spiritWord : "",
    spiritClue: mood === "dread" ? spiritClue : "",
  };
}
