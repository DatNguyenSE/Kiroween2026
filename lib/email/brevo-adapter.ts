import "server-only";
import { emailFrom, type EmailAdapter, type EmailMessage, type EmailSendResult } from "./adapter";

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

/**
 * Brevo transactional API (POST /v3/smtp/email). One recipient per call.
 * Only a 2xx response with a messageId counts as accepted (Requirement 20.4).
 */
export class BrevoEmailAdapter implements EmailAdapter {
  readonly provider = "brevo" as const;
  readonly label = "Brevo transactional email";

  constructor(
    private apiKey: string,
    private fetchImpl: typeof fetch = fetch,
    private timeoutMs = 10_000,
  ) {}

  async send(msg: EmailMessage): Promise<EmailSendResult> {
    const from = emailFrom();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(BREVO_URL, {
        method: "POST",
        headers: { "api-key": this.apiKey, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          sender: { email: from.email, name: from.name },
          to: [{ email: msg.toEmail }],
          subject: msg.subject,
          htmlContent: msg.html,
          textContent: msg.text,
          tags: ["wish-and-dread-invite"],
        }),
        signal: ctrl.signal,
      });
      if (res.status >= 200 && res.status < 300) {
        const body = (await res.json().catch(() => ({}))) as { messageId?: string };
        if (body.messageId) return { status: "accepted", providerMessageId: body.messageId };
        return { status: "failed", failureCode: "brevo_no_message_id" };
      }
      return { status: "failed", failureCode: `brevo_http_${res.status}` };
    } catch (e) {
      return { status: "failed", failureCode: (e as Error).name === "AbortError" ? "brevo_timeout" : "brevo_network" };
    } finally {
      clearTimeout(timer);
    }
  }
}
