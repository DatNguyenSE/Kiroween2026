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

/**
 * After publishing: Copy Link and Open the card. Send by Email was removed from the Creator (team decision
 * 2026-12-04); the email route and adapter stay on the server.
 */
export function SharePanel({ path, expiryAt, onAnother }: Props) {
  // Rendered only after publishing on the client, so window is available.
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  const [copied, setCopied] = useState<"idle" | "ok" | "manual">("idle");
  const linkRef = useRef<HTMLInputElement>(null);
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
