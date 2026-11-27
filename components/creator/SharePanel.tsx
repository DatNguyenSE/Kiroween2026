"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { WaxSeal } from "../decor";

interface Props {
  token: string;
  path: string;
  expiryAt: string;
  anonymous: boolean;
  onAnother: () => void;
}

interface SendResult {
  ok: boolean;
  message: string;
  provider?: "mock" | "brevo";
}

/**
 * After publishing: Copy Link and Send by Email are both always available
 * (Requirement 7.2–7.6). A failed email leaves the card and link untouched.
 */
export function SharePanel({ token, path, expiryAt, anonymous, onAnother }: Props) {
  // Rendered only after publishing on the client, so window is available.
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  const [copied, setCopied] = useState<"idle" | "ok" | "manual">("idle");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  const sendingRef = useRef(false);
  const link = `${origin}${path}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("ok");
    } catch {
      linkRef.current?.select();
      setCopied("manual");
    }
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingRef.current) return; // double-click guard; the server also deduplicates
    const value = email.trim();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(value)) {
      setEmailError("Enter one valid email address, like name@example.com.");
      return;
    }
    setEmailError(null);
    sendingRef.current = true;
    setSending(true);
    try {
      const res = await fetch(`/api/cards/${token}/email`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: value }) });
      const body = await res.json().catch(() => ({}));
      if (res.ok && (body.status === "accepted" || body.status === "sending")) setResult({ ok: true, message: body.message, provider: body.provider });
      else setResult({ ok: false, message: body.message ?? body.error?.message ?? "The email could not be sent. Your link still works." });
    } catch {
      setResult({ ok: false, message: "We could not reach the server. Your card is safe, so copy the link or try again." });
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  return (
    <section className="panel" aria-labelledby="sealed-h" data-testid="share-panel" style={{ maxWidth: 680, margin: "0 auto" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <WaxSeal className="share-seal" />
        <div>
          <h2 id="sealed-h" style={{ margin: 0 }}>
            Your letter is sealed
          </h2>
          <p className="help" style={{ margin: 0 }}>
            The link works until {new Date(expiryAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}. Anyone with the link can open it.
          </p>
        </div>
      </div>
      <h3>Copy Link</h3>
      <div className="share-link">
        <label htmlFor="card-link" className="visually-hidden">
          Card link
        </label>
        <input id="card-link" ref={linkRef} type="text" readOnly value={link} onFocus={(e) => e.currentTarget.select()} data-testid="card-link" />
        <button type="button" className="btn btn-primary" onClick={copy} data-testid="copy-link">
          Copy Link
        </button>
      </div>
      <p aria-live="polite" className="help">
        {copied === "ok" ? "Link copied." : copied === "manual" ? "Your browser blocked copying. The link is selected, so press Ctrl+C or Cmd+C." : ""}
      </p>

      <h3>Send by Email</h3>
      <form onSubmit={send} noValidate>
        <div className="field">
          <label htmlFor="recipient-email">Recipient&apos;s email</label>
          <input
            id="recipient-email"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!emailError}
            aria-describedby="email-help"
            data-testid="recipient-email"
          />
          <span id="email-help" className="help">
            One address. We send a short invitation {anonymous ? "titled “You have a mystery letter”, without your name" : "with your name"}. The address is not stored in plain text.
          </span>
          {emailError && <span className="error">{emailError}</span>}
        </div>
        <button type="submit" className="btn btn-ghost" disabled={sending} data-testid="send-email">
          {sending ? "Sending…" : "Send by Email"}
        </button>
      </form>
      {result && (
        <div className={`notice ${result.ok ? (result.provider === "mock" ? "warn" : "ok") : "error"}`} role="status" data-testid="email-result">
          {result.message}
          {result.ok && result.provider === "mock" && (
            <>
              {" "}
              <a href="/dev/mailbox" target="_blank" rel="noreferrer">
                Open the local mock mailbox
              </a>
              .
            </>
          )}
          {!result.ok && <> Copy Link above still works.</>}
        </div>
      )}

      <div className="cta-row">
        <Link className="btn btn-ghost" href={path} target="_blank" data-testid="open-card">
          Open the card
        </Link>
        <button type="button" className="btn btn-ghost" onClick={onAnother}>
          Make another card
        </button>
      </div>
    </section>
  );
}
