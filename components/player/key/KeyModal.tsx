"use client";

/**
 * The key lock on the Dread wooden box (rituals-contract.md, "Wooden box and the lying demon").
 *
 *   <KeyModal state="locked" | "unlocked" length={n} reduced sfx onSummon onSubmit={(value) => void} />
 *
 * A real modal dialog (portal to `document.body`, z-index 950, under the HandScare at 1000) styled as a small
 * chalkboard card that matches the greeting card on the table: the top of the card's back
 * (`/photo/card/key-{theme}.webp`, holly and a bauble for Christmas, webs, the moon and bats for Halloween),
 * chalk lettering in Patrick Hand and chalk blanks for the letters. Only a very light scrim behind it, so the
 * room stays visible. Focus is trapped inside and restored to the element that had it before the modal
 * opened. Escape does nothing (the box does not let go).
 *
 *   locked    the row of `length` chalk blanks is smudged, dimmed and disabled, with "Only the dead know the
 *             key." The only action is "Summon the demon" (`key-summon`), which plays a low boom ("summon") and calls `onSummon`.
 *   unlocked  the lock clicks, the smudge clears and the input takes focus. Letters
 *             A to Z only, uppercased, at most `length`. Enter or "Open the box" (`key-submit`) calls
 *             `onSubmit(value)` once per submit, when all `length` letters are in.
 *
 * Testids: `key-modal` (with `data-state`), `key-input`, `key-summon`, `key-submit`.
 * Reduced motion: every change is an opacity fade.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import "@fontsource/patrick-hand/latin-400.css";
import "./key.css";

export type KeyState = "locked" | "unlocked";

export interface KeyModalProps {
  state: KeyState;
  /** The number of letters in the key (the secret word length). */
  length: number;
  /** The occasion, which picks the chalkboard art (the same card as on the table). */
  theme: "christmas" | "halloween";
  reduced: boolean;
  sfx?: (name: string) => void;
  onSummon: () => void;
  onSubmit: (value: string) => void;
}

const noopSubscribe = () => () => {};

/** Keeps letters A to Z only, uppercased, at most `max`. Diacritics are dropped to their base letter. */
export function cleanKey(raw: string, max: number): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, Math.max(0, max));
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function KeyModal({ state, length, theme, reduced, sfx, onSummon, onSubmit }: KeyModalProps) {
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const n = Math.max(1, Math.min(12, Math.floor(length) || 1));
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const plateRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const summonRef = useRef<HTMLButtonElement>(null);
  const sfxRef = useRef(sfx);
  const busy = useRef(false);
  const uid = `key${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const locked = state === "locked";

  useLayoutEffect(() => {
    sfxRef.current = sfx;
  });

  // Remember who had focus before the modal, and give it back on close.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => {
      if (before && before.isConnected && typeof before.focus === "function") before.focus();
    };
  }, []);

  // Each state change: the lock clicks open (also when the modal opens already unlocked), focus moves.
  useEffect(() => {
    if (!mounted) return;
    busy.current = false;
    if (state === "unlocked") {
      sfxRef.current?.("lockclick");
      // Let the blur start lifting before the caret appears.
      const t = window.setTimeout(() => inputRef.current?.focus(), reduced ? 0 : 120);
      return () => window.clearTimeout(t);
    }
    summonRef.current?.focus();
  }, [state, mounted, reduced]);

  if (!mounted) return null;

  const full = value.length === n;
  const submit = () => {
    if (locked || !full || busy.current) return;
    busy.current = true;
    onSubmit(value);
    // A new attempt is allowed on the next keystroke.
  };
  const summon = () => {
    if (!locked) return;
    // One low boom, as if something woke under the table (team decision 2026-12-04: no breathy whisper).
    sfxRef.current?.("summon");
    onSummon();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      // The box does not let go: Escape does nothing.
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key !== "Tab") return;
    const items = Array.from(plateRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (items.length === 0) {
      e.preventDefault();
      return;
    }
    const i = items.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    items[(i + (e.shiftKey ? items.length - 1 : 1) + items.length) % items.length]?.focus();
  };

  const letters = Array.from({ length: n }, (_, i) => value[i] ?? "");
  const active = locked || !focused ? -1 : Math.min(value.length, n - 1);

  return createPortal(
    <div
      ref={rootRef}
      className={`key-overlay${reduced ? " key-reduced" : ""}`}
      data-state={state}
      onKeyDown={onKeyDown}
      // A click on the scene keeps focus in the dialog.
      onMouseDown={(e) => {
        if (e.target === rootRef.current) e.preventDefault();
      }}
    >
      <div
        ref={plateRef}
        className="key-plaque"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        aria-describedby={`${uid}-hint`}
        data-testid="key-modal"
        data-state={state}
        data-theme={theme}
      >
        <h2 id={`${uid}-title`} className="key-title">
          This box needs a key.
        </h2>
        <form
          className="key-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="key-slots-wrap">
            <div className="key-slots" aria-hidden="true">
              {letters.map((ch, i) => (
                <span key={i} className={`key-slot${ch ? " is-filled" : ""}${i === active ? " is-active" : ""}`}>
                  {ch}
                </span>
              ))}
            </div>
            <input
              ref={inputRef}
              className="key-input"
              data-testid="key-input"
              aria-label={`Key, ${n} letters`}
              disabled={locked}
              value={value}
              maxLength={n}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              inputMode="text"
              enterKeyHint="go"
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => {
                busy.current = false;
                setValue(cleanKey(e.target.value, n));
              }}
            />
          </div>
          <p id={`${uid}-hint`} className="key-hint">
            {locked ? "Only the dead know the key." : `Enter the ${n} letters of the key.`}
          </p>
          <div className="key-actions">
            {locked ? (
              <button ref={summonRef} type="button" className="key-btn key-btn-sigil" data-testid="key-summon" onClick={summon}>
                <span>Summon the demon</span>
              </button>
            ) : (
              <button type="submit" className="key-btn key-btn-brass" data-testid="key-submit" aria-disabled={!full}>
                <span>Open the box</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
