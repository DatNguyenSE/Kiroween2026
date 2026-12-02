"use client";

/**
 * The key lock on the Dread wooden box (rituals-contract.md, "Wooden box and the lying demon").
 *
 *   <KeyModal state="locked" | "unlocked" length={n} reduced sfx onSummon onSubmit={(value) => void} />
 *
 * A real modal dialog (portal to `document.body`, z-index 950, under the HandScare at 1000): a carved
 * dark-wood plaque with an aged brass keyhole escutcheon, lit by candlelight from below, over a dimmed
 * and slightly blurred scene. Focus is trapped inside and restored to the element that had it before the
 * modal opened. Escape does nothing (the box does not let go).
 *
 *   locked    the row of `length` engraved letter slots is blurred, dimmed and disabled, a chain and a small
 *             padlock lie across it, with "Only the dead know the key." The only action is "Summon the
 *             demon" (`key-summon`), which whispers and calls `onSummon`.
 *   unlocked  the lock clicks, the chain falls away, the slots sharpen and the input takes focus. Letters
 *             A to Z only, uppercased, at most `length`. Enter or "Open the box" (`key-submit`) calls
 *             `onSubmit(value)` once per submit, when all `length` letters are in.
 *
 * Testids: `key-modal` (with `data-state`), `key-input`, `key-summon`, `key-submit`.
 * Reduced motion: every change is an opacity fade.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import "./key.css";

export type KeyState = "locked" | "unlocked";

export interface KeyModalProps {
  state: KeyState;
  /** The number of letters in the key (the secret word length). */
  length: number;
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

export function KeyModal({ state, length, reduced, sfx, onSummon, onSubmit }: KeyModalProps) {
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
    sfxRef.current?.("whisper");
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
      // A click on the dimmed scene keeps focus in the dialog.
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
      >
        <div className="key-wood" aria-hidden="true" />
        <div className="key-candle" aria-hidden="true" />
        <Escutcheon uid={uid} locked={locked} />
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
            {locked ? <Chain /> : null}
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

/** The aged brass keyhole plate, screwed into the wood. Scratches and patina come from SVG noise. */
function Escutcheon({ uid, locked }: { uid: string; locked: boolean }) {
  return (
    <svg className="key-escutcheon" viewBox="0 0 120 150" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${uid}-brass`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#3e2a0f" />
          <stop offset="0.25" stopColor="#8a6428" />
          <stop offset="0.48" stopColor="#5e4118" />
          <stop offset="0.74" stopColor="#b88a42" />
          <stop offset="1" stopColor="#3a250b" />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="0.5" cy="1.05" r="0.75">
          <stop offset="0" stopColor="#ffcf7a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffcf7a" stopOpacity="0" />
        </radialGradient>
        <filter id={`${uid}-wear`} x="0" y="0" width="100%" height="100%">
          {/* Fine hairline scratches running across the plate, pale brass, faint. */}
          <feTurbulence type="fractalNoise" baseFrequency="0.035 0.9" numOctaves="2" seed="7" result="scr" />
          <feColorMatrix in="scr" type="matrix" values="0 0 0 0 0.98  0 0 0 0 0.86  0 0 0 0 0.62  0 0 0 7 -5.1" result="lines" />
          {/* Dark verdigris and grime settled into the low spots. */}
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="4" seed="3" result="blot" />
          <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0.16  0 0 0 0 0.22  0 0 0 0 0.16  0 0 0 3.2 -1.75" result="patina" />
          <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="11" result="grime" />
          <feColorMatrix in="grime" type="matrix" values="0 0 0 0 0.08  0 0 0 0 0.05  0 0 0 0 0.02  0 0 0 2.4 -1.1" result="dirt" />
          <feComposite in="dirt" in2="SourceGraphic" operator="in" result="d2" />
          <feComposite in="lines" in2="SourceGraphic" operator="in" result="l2" />
          <feComposite in="patina" in2="SourceGraphic" operator="in" result="p2" />
          <feMerge>
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="d2" />
            <feMergeNode in="p2" />
            <feMergeNode in="l2" />
          </feMerge>
        </filter>
        <filter id={`${uid}-drop`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="-3" stdDeviation="2.4" floodColor="#000" floodOpacity="0.75" />
        </filter>
      </defs>
      {/* The plate: a tall shield with ogee shoulders, the classic Victorian keyhole escutcheon. */}
      <g filter={`url(#${uid}-drop)`}>
        <path
          d="M60 4 C72 4 80 14 92 16 C104 18 112 26 112 40 L112 112 C112 128 98 134 86 136 C74 138 68 146 60 146 C52 146 46 138 34 136 C22 134 8 128 8 112 L8 40 C8 26 16 18 28 16 C40 14 48 4 60 4 Z"
          fill={`url(#${uid}-brass)`}
          filter={`url(#${uid}-wear)`}
        />
      </g>
      {/* A bevelled rim. */}
      <path
        d="M60 11 C70 11 77 20 89 22 C99 24 105 30 105 41 L105 111 C105 123 94 128 84 130 C73 132 67 139 60 139 C53 139 47 132 36 130 C26 128 15 123 15 111 L15 41 C15 30 21 24 31 22 C43 20 50 11 60 11 Z"
        fill="none"
        stroke="#2a1906"
        strokeOpacity="0.55"
        strokeWidth="1.4"
      />
      <path
        d="M60 12.5 C70 12.5 77 21.5 89 23.5 C98 25 103.5 31 103.5 41"
        fill="none"
        stroke="#f6d48e"
        strokeOpacity="0.45"
        strokeWidth="1"
      />
      {/* Candlelight from below catching the lower edge. */}
      <path
        d="M8 40 L112 40 L112 112 C112 128 98 134 86 136 C74 138 68 146 60 146 C52 146 46 138 34 136 C22 134 8 128 8 112 Z"
        fill={`url(#${uid}-glow)`}
      />
      {/* Four slotted screws. */}
      {[
        [60, 22],
        [60, 128],
        [22, 76],
        [98, 76],
      ].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${[18, -34, 62, 5][i]})`}>
          <circle r="4.6" fill="#3a2508" />
          <circle r="3.8" fill={`url(#${uid}-brass)`} />
          <rect x="-3.6" y="-0.6" width="7.2" height="1.2" fill="#1d1104" />
        </g>
      ))}
      {/* The keyhole: a deep black bore with a worn brass lip. */}
      <g transform="translate(60 70)">
        <path d="M0 -17 A11 11 0 0 1 6.2 3 L10 30 L-10 30 L-6.2 3 A11 11 0 0 1 0 -17 Z" fill="#c9974a" opacity="0.5" transform="translate(0 1.4)" />
        <path d="M0 -16 A10 10 0 0 1 5.4 2.6 L8.6 28 L-8.6 28 L-5.4 2.6 A10 10 0 0 1 0 -16 Z" fill="#050302" />
        <path d="M-6 -10 A8 8 0 0 1 6 -10" fill="none" stroke="#000" strokeWidth="2" opacity="0.8" />
        <ellipse className="key-hole-ember" cx="0" cy="18" rx="3.2" ry="7" fill="#ff4a1c" opacity={locked ? 0.35 : 0} />
      </g>
    </svg>
  );
}

/** A rusted iron chain across the slots, held by a small padlock. Decorative. */
function Chain() {
  const links = Array.from({ length: 13 }, (_, i) => i);
  return (
    <div className="key-chain" aria-hidden="true">
      <svg viewBox="0 0 320 40" preserveAspectRatio="none" className="key-chain-links">
        <defs>
          <linearGradient id="key-iron" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8a8378" />
            <stop offset="0.45" stopColor="#3b342c" />
            <stop offset="1" stopColor="#15110d" />
          </linearGradient>
        </defs>
        {links.map((i) => {
          const x = 6 + i * 24.4;
          const y = 20 + Math.sin(i * 0.9) * 2.4;
          return i % 2 === 0 ? (
            <rect key={i} x={x} y={y - 7} width="30" height="14" rx="7" fill="none" stroke="url(#key-iron)" strokeWidth="4.2" />
          ) : (
            <rect key={i} x={x + 6} y={y - 2.2} width="18" height="4.4" rx="2.2" fill="url(#key-iron)" />
          );
        })}
      </svg>
      <svg viewBox="0 0 44 54" className="key-chain-lock">
        <defs>
          <linearGradient id="key-lockbody" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#c99a4b" />
            <stop offset="0.5" stopColor="#6e4a17" />
            <stop offset="1" stopColor="#2d1c06" />
          </linearGradient>
        </defs>
        <path d="M11 24 L11 15 A11 11 0 0 1 33 15 L33 24" fill="none" stroke="#4a4237" strokeWidth="5.5" strokeLinecap="round" />
        <path d="M11 24 L11 15 A11 11 0 0 1 33 15" fill="none" stroke="#9a9184" strokeWidth="1.4" opacity="0.6" />
        <rect x="3" y="22" width="38" height="30" rx="5" fill="url(#key-lockbody)" stroke="#1d1204" strokeWidth="1.2" />
        <circle cx="22" cy="34" r="3.6" fill="#0a0603" />
        <path d="M20.6 35 L19.6 44 L24.4 44 L23.4 35 Z" fill="#0a0603" />
        <path d="M6 25 L38 25" stroke="#f3cf88" strokeOpacity="0.35" strokeWidth="1" />
      </svg>
    </div>
  );
}
