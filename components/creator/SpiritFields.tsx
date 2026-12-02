"use client";

import { useId } from "react";
import { isSpiritWord, normalizeSpiritWord, spiritDefaults } from "@/lib/cards/spirit";
import { SPIRIT } from "@/lib/config";
import "./haunted.css";

/** The same rules and English messages as the server (lib/cards/validate.ts, Requirement 45). */
export function spiritFieldErrors(word: string, clue: string): { spiritWord?: string; spiritClue?: string } {
  const raw = word.trim();
  const e: { spiritWord?: string; spiritClue?: string } = {};
  if (raw && (!isSpiritWord(normalizeSpiritWord(raw)) || raw.length > 64)) {
    e.spiritWord = `The secret word needs ${SPIRIT.wordMinLetters} to ${SPIRIT.wordMaxLetters} letters (A to Z).`;
  }
  if (clue.trim().replace(/\s+/g, " ").length > SPIRIT.clueMaxChars) e.spiritClue = `The clue must be ${SPIRIT.clueMaxChars} characters or fewer.`;
  return e;
}

interface Props {
  word: string;
  clue: string;
  /** The sender name as it will be stored ("" when anonymous), for the default word. */
  senderName: string;
  onWord: (v: string) => void;
  onClue: (v: string) => void;
  errors: { spiritWord?: string; spiritClue?: string };
}

/**
 * Dread Creator only (Requirement 45): the secret word the Recipient must spell on the spirit board, and the
 * clue the board shows. Both are optional; blank means the default rule (`spiritDefaults`). The live preview
 * shows the word as the board will ask for it, after normalizing ("Đạt" -> DAT).
 */
export function SpiritFields({ word, clue, senderName, onWord, onClue, errors }: Props) {
  const id = useId();
  const fallback = spiritDefaults(senderName, "", "");
  const typed = normalizeSpiritWord(word);
  const usingDefault = !word.trim();
  const shown = usingDefault ? fallback.word : typed;
  const placeholderClue = spiritDefaults(senderName, word, "").clue;
  const valid = usingDefault || isSpiritWord(typed);

  return (
    <fieldset className="sp-fields" data-testid="spirit-fields">
      <legend>The spirit board</legend>
      <p className="help sp-intro">The letter will not open until they spell your secret word on a spirit board. One wrong letter, and the hand comes for them.</p>

      <div className="field">
        <label htmlFor={`${id}-word`}>Secret word</label>
        <input
          id={`${id}-word`}
          type="text"
          value={word}
          maxLength={64}
          placeholder={fallback.word}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(e) => onWord(e.target.value)}
          aria-invalid={!!errors.spiritWord}
          aria-describedby={`${id}-word-help ${id}-word-board${errors.spiritWord ? ` ${id}-word-err` : ""}`}
          data-testid="spirit-word"
        />
        <span className="help" id={`${id}-word-help`}>
          {SPIRIT.wordMinLetters} to {SPIRIT.wordMaxLetters} letters. Accents and spaces are dropped. Leave it blank to use{" "}
          {fallback.word === SPIRIT.fallbackWord ? `"${SPIRIT.fallbackWord}"` : "your name"}.
        </span>
        <p className="sp-board" id={`${id}-word-board`} aria-live="polite" data-valid={valid || undefined} data-testid="spirit-word-preview">
          <span className="sp-board-label">{usingDefault ? "On the board (default):" : "On the board:"}</span>
          {shown ? (
            <span className="sp-tiles" aria-label={shown.split("").join(" ")}>
              {shown.split("").map((c, i) => (
                <span key={i} className="sp-tile" aria-hidden="true">
                  {c}
                </span>
              ))}
            </span>
          ) : (
            <span className="sp-none">no letters yet</span>
          )}
          {!usingDefault && (
            <span className="sp-count">
              {typed.length}/{SPIRIT.wordMaxLetters}
            </span>
          )}
        </p>
        {errors.spiritWord && (
          <span className="error" id={`${id}-word-err`}>
            {errors.spiritWord}
          </span>
        )}
      </div>

      <div className="field">
        <label htmlFor={`${id}-clue`}>Clue</label>
        <input
          id={`${id}-clue`}
          type="text"
          value={clue}
          maxLength={SPIRIT.clueMaxChars}
          placeholder={placeholderClue}
          autoComplete="off"
          onChange={(e) => onClue(e.target.value)}
          aria-invalid={!!errors.spiritClue}
          aria-describedby={`${id}-clue-help${errors.spiritClue ? ` ${id}-clue-err` : ""}`}
          data-testid="spirit-clue-input"
        />
        <span className="help" id={`${id}-clue-help`}>
          Shown on the board. {clue.length}/{SPIRIT.clueMaxChars} characters. Leave it blank for the default.
        </span>
        {errors.spiritClue && (
          <span className="error" id={`${id}-clue-err`}>
            {errors.spiritClue}
          </span>
        )}
      </div>
    </fieldset>
  );
}
