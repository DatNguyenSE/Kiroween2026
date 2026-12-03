import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setStorageForTests } from "@/lib/storage/adapter";
import { LocalStorageAdapter } from "@/lib/storage/local-adapter";

export function withTempStorage(): LocalStorageAdapter {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wd-store-"));
  const s = new LocalStorageAdapter(root);
  setStorageForTests(s);
  return s;
}

export function setClock(iso: string | null) {
  if (iso) process.env.CLOCK_OVERRIDE_ISO = iso;
  else delete process.env.CLOCK_OVERRIDE_ISO;
}

/** Christmas and Halloween only (carton box sprint). Both Templates are Animated_Cards, so they cannot mix with uploads. */
export const templateSlot = { kind: "template", templateId: "halloween-dread" };
export const wishTemplateSlot = { kind: "template", templateId: "halloween-wish" };

let n = 0;
export function cardBody(over: Record<string, unknown> = {}) {
  n += 1;
  return {
    publishRequestId: `req-${Date.now()}-${n}-padpadpadpadpad`,
    recipientName: "Sam",
    occasion: "halloween",
    openingText: "Happy Halloween, Sam!",
    finalMessage: "I love you.",
    senderName: "Alex",
    anonymous: false,
    greeting: templateSlot,
    scare: templateSlot,
    ...over,
  };
}

export const fixture = (name: string) => path.join(process.cwd(), "fixtures", name);

/** Run the real upload path: sign, write bytes as the browser would, complete. */
export async function uploadFixture(store: LocalStorageAdapter, slot: "greeting" | "scare", name: string, client = "test-client") {
  const { signUpload, completeUpload } = await import("@/lib/uploads/service");
  const bytes = fs.readFileSync(fixture(name));
  const mime = name.endsWith(".webm") ? "video/webm" : "video/mp4";
  const signed = await signUpload({ slot, mime, bytes: bytes.length }, client);
  const { getDb } = await import("@/db/client");
  const { mediaAssets } = await import("@/db/schema");
  const { eq } = await import("drizzle-orm");
  const db = await getDb();
  const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, signed.assetId));
  await store.writeBytes(row.originalPathname, bytes);
  const status = await completeUpload({ assetId: signed.assetId, secret: signed.secret });
  return { ...signed, status };
}
