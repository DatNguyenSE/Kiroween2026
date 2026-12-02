import { ImageResponse } from "next/og";
import { lookupCard } from "@/lib/cards/service";

/**
 * Link_Preview_Image (Requirement 33): one plain envelope for every card, Wish or Dread, with the
 * recipient name and a stamp. Unknown, malformed and expired tokens get the same generic envelope.
 * A read-only lookup, so a chat app fetching the preview never changes the card (8.9, 33.4).
 */
export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "A sealed letter from Wish & Dread";

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await lookupCard(token);
  const name = r.state === "ok" ? (r.card.recipientName ?? "").trim().slice(0, 40) : "";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(160deg, #f3e9d6, #e2d2b4)" }}>
        <div
          style={{
            position: "relative",
            width: 860,
            height: 470,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "#fbf6ec",
            border: "2px solid #d8c7a6",
            borderRadius: 18,
            boxShadow: "0 30px 60px rgba(60, 40, 20, 0.25)",
          }}
        >
          {/* The flap, drawn as a soft V. */}
          <svg width="860" height="210" viewBox="0 0 860 210" style={{ position: "absolute", top: 0, left: 0 }}>
            <polygon points="0,0 860,0 430,200" fill="#eadcc2" stroke="#d8c7a6" strokeWidth="2" />
          </svg>
          {/* The stamp. */}
          <div style={{ position: "absolute", top: 34, right: 40, width: 104, height: 126, display: "flex", alignItems: "center", justifyContent: "center", background: "#fff", border: "4px dashed #b98b5b", color: "#8a3b2e", fontSize: 30 }}>
            W&amp;D
          </div>
          <div style={{ display: "flex", marginTop: 150, fontSize: 28, letterSpacing: 4, color: "#7a6448", textTransform: "uppercase" }}>A personal greeting</div>
          <div style={{ display: "flex", marginTop: 18, fontSize: 64, color: "#3b2a1a" }}>{name ? `For ${name}` : "You have a letter"}</div>
          <div style={{ display: "flex", marginTop: 26, fontSize: 26, color: "#7a6448" }}>Wish &amp; Dread</div>
        </div>
      </div>
    ),
    size,
  );
}
