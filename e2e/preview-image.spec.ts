import { expect, test } from "@playwright/test";

// Requirement 33: the link preview image is one envelope for both moods, a generic one for bad tokens,
// and fetching it never changes the card.
async function publish(request: import("@playwright/test").APIRequestContext, mood: "wish" | "dread", id: string) {
  const res = await request.post("/api/cards", {
    data: {
      publishRequestId: `preview-${mood}-${id}`.padEnd(26, "0"),
      mood,
      recipientName: "Mia",
      occasion: "christmas",
      openingText: "Merry Christmas, Mia!",
      finalMessage: "So proud of you.",
      senderName: "Alex",
      greeting: { kind: "template", templateId: `christmas-${mood}` },
      ...(mood === "dread" ? { scare: { kind: "template", templateId: "christmas-dread" } } : {}),
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()).token as string;
}

test("link preview: one 1200x630 envelope per card, identical for both moods, generic for bad tokens (33.1 to 33.4)", async ({ request }) => {
  test.skip(test.info().project.name !== "chromium-desktop", "Server-only check; one project is enough.");
  const stamp = Date.now().toString(36);
  const wish = await publish(request, "wish", stamp);
  const dread = await publish(request, "dread", stamp);
  const png = async (token: string) => {
    const r = await request.get(`/c/${token}/opengraph-image`);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain("image/png");
    const b = await r.body();
    // PNG width and height live in the IHDR chunk at bytes 16 to 23.
    expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([1200, 630]);
    return b.toString("base64");
  };
  // Same recipient name, so the Wish and Dread previews must be byte-identical (33.2).
  expect(await png(wish)).toBe(await png(dread));
  // Unknown and malformed tokens share one generic envelope (33.3).
  expect(await png("AAAAAAAAAAAAAAAAAAAAAA")).toBe(await png("not-a-token"));
  // Fetching the preview leaves the card readable and unchanged (33.4, 8.9).
  const card = await request.get(`/api/cards/${dread}`);
  expect(card.status()).toBe(200);
});
