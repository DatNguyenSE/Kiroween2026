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
      html: msg.html,
      text: msg.text,
    });
    return { status: "accepted", providerMessageId: `mock-${randomUUID()}` };
  }
}
