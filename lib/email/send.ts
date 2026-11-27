import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { emailSends } from "@/db/schema";
import { lookupCard } from "../cards/service";
import { saltedHash, sha256 } from "../cards/token";
import { now } from "../clock";
import { appBaseUrl, LIMITS, RATE_LIMITS } from "../config";
import { AppError, NOT_FOUND } from "../errors";
import { DAY, enforce, HOUR } from "../ratelimit";
import { getEmailAdapter } from "./adapter";
import { buildInvite } from "./template";

export interface SendOutcome {
  status: "accepted" | "failed" | "sending";
  duplicate: boolean;
  provider: "mock" | "brevo";
  providerLabel: string;
  message: string;
}

const EMAIL_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/**
 * Send one invitation (Requirement 19, 20). Duplicate requests in the
 * idempotency window return the first result without sending again. A failed
 * send never touches the card, so Copy Link keeps working (7.6).
 */
export async function sendInvite(token: string, body: unknown, client: string, origin: string): Promise<SendOutcome> {
  const b = (body ?? {}) as Record<string, unknown>;
  const email = typeof b.email === "string" ? b.email.trim() : "";
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    throw new AppError(400, "invalid_email", "Enter one valid email address, like name@example.com.");
  }
  const r = await lookupCard(token);
  if (r.state === "not_found") throw NOT_FOUND();
  if (r.state === "expired") throw new AppError(410, "expired", "This surprise has expired");
  const card = r.card;
  const adapter = await getEmailAdapter();
  const emailHash = saltedHash("email", email);
  const idempotencyKey = sha256(`${card.id}|${emailHash}`);
  const t = now().getTime();
  const db = await getDb();

  const describe = (status: SendOutcome["status"], duplicate: boolean): SendOutcome => ({
    status,
    duplicate,
    provider: adapter.provider,
    providerLabel: adapter.label,
    message:
      status === "accepted"
        ? duplicate
          ? "This letter was already sent to that address a moment ago. We did not send it twice."
          : adapter.provider === "mock"
            ? "Saved to the local mock mailbox. No real email was sent."
            : "Sent. The email provider accepted your letter."
        : status === "sending"
          ? "This letter is already on its way. We did not send it twice."
          : "The email could not be sent. Your card is safe, so you can copy the link instead or try again.",
  });

  const [existing] = await db.select().from(emailSends).where(and(eq(emailSends.cardId, card.id), eq(emailSends.idempotencyKey, idempotencyKey))).limit(1);
  if (existing) {
    const age = t - existing.createdAt.getTime();
    // Same card + address inside the window: report the first result, do not send again (20.6).
    if (existing.status === "accepted" && age < LIMITS.emailIdempotencyWindowMs) return describe("accepted", true);
    // A send still in flight; after 2 minutes it is treated as failed (crashed request).
    if (existing.status === "sending" && age < 2 * 60 * 1000) return describe("sending", true);
    // Failed, stale, or outside the window: allow a new send.
    await db.delete(emailSends).where(and(eq(emailSends.id, existing.id), eq(emailSends.status, existing.status)));
  }

  await enforce("email-card", card.id, RATE_LIMITS.emailPerCardPerDay, DAY, "emails for this card");
  await enforce("email-client", client, RATE_LIMITS.emailPerClientPerHour, HOUR, "emails");
  await enforce("email-global", "all", RATE_LIMITS.emailGlobalPerDay, DAY, "emails across Wish & Dread today");

  const inserted = await db
    .insert(emailSends)
    .values({ cardId: card.id, idempotencyKey, recipientEmailHash: emailHash, status: "sending", provider: adapter.provider, createdAt: new Date(t) })
    .onConflictDoNothing()
    .returning({ id: emailSends.id });
  if (inserted.length === 0) return describe("sending", true);

  const invite = buildInvite({ senderName: card.isAnonymous ? null : card.senderDisplayName, link: `${appBaseUrl(origin)}/c/${card.token}` });
  const result = await adapter.send({ toEmail: email, ...invite }).catch(() => ({ status: "failed" as const, failureCode: "adapter_error", providerMessageId: undefined }));
  await db
    .update(emailSends)
    .set({ status: result.status, providerMessageId: result.providerMessageId ?? null, failureCode: result.failureCode ?? null })
    .where(eq(emailSends.id, inserted[0].id));
  if (result.status === "failed") console.warn("email send failed", { provider: adapter.provider, code: result.failureCode });
  return describe(result.status, false);
}
