"use client";

import { useEffect, useRef, useState } from "react";
import { KeyModal, type KeyState } from "@/components/player/key/KeyModal";
import { createSfx, isSfxName, type Sfx } from "@/components/player/sfx";

export function KeyReview({ initialState, length, reduced, theme }: { initialState: KeyState; length: number; reduced: boolean; theme: "christmas" | "halloween" }) {
  const sfx = useRef<Sfx | null>(null);
  const [state, setState] = useState<KeyState>(initialState);
  const [open, setOpen] = useState(true);
  const [submitted, setSubmitted] = useState<string[]>([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    sfx.current = createSfx();
    return () => sfx.current?.close();
  }, []);

  const play = (name: string) => {
    sfx.current?.unlock();
    if (isSfxName(name)) sfx.current?.play(name);
  };

  return (
    <main
      id="main"
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "#0b0705 url('/photo/spirit/table.webp') center / cover no-repeat",
        color: "#eee",
      }}
    >
      <div
        style={{
          position: "fixed",
          top: 12,
          left: 12,
          display: "grid",
          gap: 8,
          justifyItems: "start",
          background: "rgba(0,0,0,0.55)",
          padding: 12,
          borderRadius: 12,
          maxWidth: "calc(100vw - 24px)",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 22 }}>Key review</h1>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
          <button type="button" className="btn" data-testid="key-review-open" onClick={() => setOpen(true)}>
            Open modal
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            data-testid="key-review-unlock"
            onClick={() => {
              setState("unlocked");
              setOpen(true);
            }}
          >
            Unlock
          </button>
        </div>
        <p data-testid="key-review-submitted" aria-live="polite" style={{ margin: 0 }}>
          {submitted.length ? `Submitted: ${submitted.join(", ")}` : "Nothing submitted yet."}
        </p>
        <p aria-live="polite" style={{ margin: 0 }}>{note}</p>
      </div>
      {open ? (
        <KeyModal
          state={state}
          length={length}
          theme={theme}
          reduced={reduced}
          sfx={play}
          onSummon={() => {
            setOpen(false);
            setNote("Summon the demon pressed.");
          }}
          onSubmit={(v) => setSubmitted((s) => [...s, v])}
        />
      ) : null}
    </main>
  );
}
