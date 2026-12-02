import { SPIRIT } from "../config";

/** The spirit board challenge of a Dread card (Requirement 45). */
export interface SpiritChallenge {
  /** 3 to 12 letters, A to Z, uppercase. */
  word: string;
  /** The Sender's clue, plain text (React escapes it when rendered). */
  clue: string;
}

/** Letters NFD does not split into a base letter and a mark. */
const FOLD: Record<string, string> = { "Đ": "D", "đ": "d", "Ø": "O", "ø": "o", "Ł": "L", "ł": "l", "Æ": "AE", "æ": "ae", "Œ": "OE", "œ": "oe", "ß": "ss", "Þ": "TH", "þ": "th" };

/** Trim, strip diacritics, uppercase and drop everything outside A to Z ("Lê Thị Hoa" -> "LETHIHOA"). */
export function normalizeSpiritWord(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .replace(/[ĐđØøŁłÆæŒœßÞþ]/g, (c) => FOLD[c] ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
}

export const isSpiritWord = (w: string) => /^[A-Z]+$/.test(w) && w.length >= SPIRIT.wordMinLetters && w.length <= SPIRIT.wordMaxLetters;

/**
 * The stored challenge. A valid word wins; a blank word becomes the sender name when it gives
 * 3 to 12 letters, else "BOO". A blank clue gets the default that matches where the word came from.
 */
export function spiritDefaults(senderName: string | null | undefined, word: string | null | undefined, clue: string | null | undefined): SpiritChallenge {
  const given = normalizeSpiritWord(word ?? "");
  const fromSender = normalizeSpiritWord(senderName ?? "");
  const usesSender = !isSpiritWord(given) && isSpiritWord(fromSender);
  const finalWord = isSpiritWord(given) ? given : usesSender ? fromSender : SPIRIT.fallbackWord;
  const c = (clue ?? "").replace(/\s+/g, " ").trim().slice(0, SPIRIT.clueMaxChars);
  return { word: finalWord, clue: c || (usesSender ? SPIRIT.clueFromSender : SPIRIT.clueDefault) };
}
