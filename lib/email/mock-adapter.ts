import "server-only";
import { randomUUID } from "node:crypto";
import { getDb } from "@/db/client";
import { mockMailbox } from "@/db/schema";
import { testHooksEnabled } from "../config";
import { emailFrom, type EmailAdapter, type EmailMessage, type EmailSendResult } from "./adapter";

export const MOCK_LABEL = "Local mock mailbox, not real email";

/**
 * Default when BREVO_API_KEY is unset. Stores the message in the local
 * mailbox shown at /dev/mailbox. Nothing leaves this machine.
 * Test hook: with E2E_TEST_HOOKS=1, recipients at @fail.test simulate a
 * provider rejection.
 */
export class MockEmailAdapter implements EmailAdapter {
  readonly provider = "mock" as const;
  readonly label = MOCK_LABEL;

  async send(msg: EmailMessage): Promise<EmailSendResult> {
    if (testHooksEnabled() && msg.toEmail.toLowerCase().endsWith("@fail.test")) {
      return { status: "failed", failureCode: "mock_rejected" };
    }
    const db = await getDb();
    await db.insert(mockMailbox).values({
      toEmail: msg.toEmail,
      fromEmail: emailFrom().email,
      subject: msg.subject,
      // The stored copy carries the label too, so it can never pass for real mail (20.3).
      html: `<div style="background:#fff3cd;color:#5c4400;padding:8px 12px;font:14px Arial,sans-serif;border-bottom:2px solid #c9a227">${MOCK_LABEL}</div>${msg.html}`,
      text: `[${MOCK_LABEL}]\n\n${msg.text}`,
    });
    return { status: "accepted", providerMessageId: `mock-${randomUUID()}` };
  }
}
