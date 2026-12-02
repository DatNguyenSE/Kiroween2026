"use client";
import { useEffect } from "react";

/**
 * Dread Creator only: every letter typed into a text field drops one small creature out of that letter, in
 * turn a spider, a skull, a bat and a ghost, each falling down from just below the field in its own way. Purely
 * decorative: every creature is aria-hidden, takes no pointer events, stays under the labels and fields it
 * falls past, and is off under reduced motion.
 * Nothing flashes; each creature moves and fades once.
 */

const KINDS = ["spider", "skull", "bat", "ghost"] as const;
type Kind = (typeof KINDS)[number];

// Static markup only. No Sender text ever goes into these strings.
const SVG: Record<Kind, string> = {
  spider:
    '<svg viewBox="0 0 32 32"><g stroke="#e9e2d0" stroke-width="1.3" fill="none" stroke-linecap="round"><path d="M13 15 8 9 3 10M13 17 6 15 2 18M13 19 7 21 4 26M14 20 10 25 9 30M19 15l5-6 5 1M19 17l7-2 4 3M19 19l6 2 3 5M18 20l4 5 1 5"/></g><ellipse cx="16" cy="19" rx="5" ry="6" fill="#140809" stroke="#e9e2d0" stroke-width="1"/><circle cx="16" cy="12.5" r="3.3" fill="#140809" stroke="#e9e2d0" stroke-width="1"/><circle cx="14.8" cy="12.2" r=".9" fill="#ff3b3b"/><circle cx="17.2" cy="12.2" r=".9" fill="#ff3b3b"/><path d="M16 16.5v5" stroke="#a3121b" stroke-width="1.4"/></svg>',
  skull:
    '<svg viewBox="0 0 32 32"><path d="M16 3C9.4 3 5 7.6 5 13.4c0 3.6 1.7 6 4 7.4V25c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2v-4.2c2.3-1.4 4-3.8 4-7.4C27 7.6 22.6 3 16 3Z" fill="#e9e2d0" stroke="#3a2a22" stroke-width="1"/><ellipse cx="11.5" cy="14" rx="3" ry="3.4" fill="#1a0d0e"/><ellipse cx="20.5" cy="14" rx="3" ry="3.4" fill="#1a0d0e"/><path d="M16 17.5l-1.6 3h3.2Z" fill="#1a0d0e"/><path d="M12.5 23v4M16 23v4M19.5 23v4" stroke="#3a2a22" stroke-width="1"/></svg>',
  bat:
    '<svg viewBox="0 0 32 32"><path d="M16 12c-1.2-2-2.8-2-2.8-2l.6 2.4C11 10.5 6 10 2 13c3 0 4.5 1.5 5 3.5 1.5-1.2 3.5-1 4.5.5.8-1 2.5-1.2 4.5 1 2-2.2 3.7-2 4.5-1 1-1.5 3-1.7 4.5-.5.5-2 2-3.5 5-3.5-4-3-9-2.5-11.8-.6l.6-2.4s-1.6 0-2.8 2Z" fill="#140809" stroke="#e9e2d0" stroke-width=".9" stroke-linejoin="round"/><circle cx="15" cy="13.6" r=".7" fill="#ff3b3b"/><circle cx="17" cy="13.6" r=".7" fill="#ff3b3b"/></svg>',
  ghost:
    '<svg viewBox="0 0 32 32"><path d="M16 3c-5.5 0-9 4.2-9 9.5V28l3-2.4 3 2.4 3-2.4 3 2.4 3-2.4 3 2.4V12.5C25 7.2 21.5 3 16 3Z" fill="rgba(240,236,226,.92)" stroke="#3a2a22" stroke-width=".8"/><ellipse cx="12.6" cy="13" rx="1.8" ry="2.6" fill="#1a0d0e"/><ellipse cx="19.4" cy="13" rx="1.8" ry="2.6" fill="#1a0d0e"/><ellipse cx="16" cy="19" rx="1.6" ry="2.2" fill="#1a0d0e"/></svg>',
};

/** At most this many creatures on screen; fast typing drops the extra ones instead of piling them up. */
const MAX_LIVE = 18;
const LIFETIME_MS = 2400;

const MIRROR_PROPS = [
  "box-sizing", "width", "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
  "padding-top", "padding-right", "padding-bottom", "padding-left", "font-style", "font-variant", "font-weight",
  "font-stretch", "font-size", "line-height", "font-family", "text-align", "text-transform", "text-indent",
  "letter-spacing", "word-spacing", "tab-size",
];

/**
 * Where a creature starts: just under the letter just typed, so it never covers the letter. Measured on screen
 * with a hidden copy of the field.
 */
function caretPoint(el: HTMLInputElement | HTMLTextAreaElement): { x: number; y: number } {
  const cs = getComputedStyle(el);
  const mirror = document.createElement("div");
  for (const p of MIRROR_PROPS) mirror.style.setProperty(p, cs.getPropertyValue(p));
  Object.assign(mirror.style, { position: "absolute", visibility: "hidden", top: "0", left: "-9999px", overflow: "hidden" });
  const area = el instanceof HTMLTextAreaElement;
  mirror.style.whiteSpace = area ? "pre-wrap" : "pre";
  mirror.style.overflowWrap = "break-word";
  const at = el.selectionEnd ?? el.value.length;
  mirror.textContent = el.value.slice(0, at);
  const mark = document.createElement("span");
  mark.textContent = "\u200b";
  mirror.appendChild(mark);
  document.body.appendChild(mirror);
  const r = el.getBoundingClientRect();
  const border = parseFloat(cs.borderLeftWidth) || 0;
  const x = r.left + border + mark.offsetLeft - el.scrollLeft;
  const y = area ? r.top + (parseFloat(cs.borderTopWidth) || 0) + mark.offsetTop + mark.offsetHeight / 2 - el.scrollTop : r.top + r.height / 2;
  mirror.remove();
  // Half the letter down to its foot, a small gap, then half the creature (26 px) so its top sits below the text.
  const below = (parseFloat(cs.fontSize) || 16) * 0.55 + 4 + 13;
  // Never above the field's bottom edge, so the creature starts outside the field and its own label.
  const floor = r.bottom + 4 + 13;
  return { x: Math.min(Math.max(x, r.left + 8), r.right - 8), y: Math.max(Math.max(y, r.top + 4) + below, floor) };
}

let turn = 0;

/**
 * The creature goes into the field it came from, after the field's own content, so it paints in document
 * order: below the labels, legends and inputs of the fields that follow (positioned in globals.css), which
 * it falls past (31.9). Positions are converted from the screen to the creature's containing block.
 */
function spawn(host: HTMLElement, live: Set<HTMLElement>, x: number, y: number, delayMs: number) {
  if (live.size >= MAX_LIVE) return;
  const kind = KINDS[turn++ % KINDS.length];
  const el = document.createElement("span");
  el.className = `critter critter-${kind}`;
  el.setAttribute("aria-hidden", "true");
  el.style.pointerEvents = "none";
  el.style.animationDelay = `${delayMs}ms`;
  el.style.setProperty("--dx", `${Math.round((Math.random() * 2 - 1) * 26)}px`);
  el.style.setProperty("--rot", `${Math.round((Math.random() * 2 - 1) * 35)}deg`);
  el.innerHTML = SVG[kind];
  host.appendChild(el);
  const box = (el.offsetParent as HTMLElement | null)?.getBoundingClientRect() ?? { left: 0, top: 0 };
  el.style.left = `${x - box.left}px`;
  el.style.top = `${y - box.top}px`;
  live.add(el);
  window.setTimeout(() => {
    el.remove();
    live.delete(el);
  }, LIFETIME_MS + delayMs);
}

export function TypingCritters() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const live = new Set<HTMLElement>();

    const onInput = (e: Event) => {
      const t = e.target;
      const isField = t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && (t.type === "text" || t.type === "email"));
      if (!isField || !t.closest('.cr[data-mood="dread"]')) return;
      const ie = e as InputEvent;
      if (!ie.inputType?.startsWith("insert")) return;
      // One creature per letter typed; a paste lets out a few, not hundreds. Spaces let nothing out.
      const letters = (ie.data ?? "").replace(/\s/g, "").length || (ie.inputType === "insertFromPaste" ? 3 : 0);
      if (!letters) return;
      const host = t.closest<HTMLElement>(".field") ?? t.parentElement;
      if (!host) return;
      const p = caretPoint(t);
      for (let i = 0; i < Math.min(letters, 4); i++) spawn(host, live, p.x - i * 7, p.y, i * 80);
    };
    document.addEventListener("input", onInput, true);
    return () => {
      document.removeEventListener("input", onInput, true);
      live.forEach((el) => el.remove());
      live.clear();
    };
  }, []);
  return null;
}
