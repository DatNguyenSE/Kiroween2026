import "server-only";

export interface EmailMessage {
  toEmail: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailSendResult {
  status: "accepted" | "failed";
  providerMessageId?: string;
  failureCode?: string;
}

export interface EmailAdapter {
  readonly provider: "mock" | "brevo";
  /** Human label shown to the sender, so mock mail is never mistaken for real email. */
  readonly label: string;
  send(msg: EmailMessage): Promise<EmailSendResult>;
}

export function emailFrom(): { email: string; name: string } {
  return {
    email: process.env.EMAIL_FROM?.trim() || "letters@wish-and-dread.local",
    name: process.env.EMAIL_FROM_NAME?.trim() || "Wish & Dread",
  };
}

export async function getEmailAdapter(): Promise<EmailAdapter> {
  const key = process.env.BREVO_API_KEY?.trim();
  if (key) {
    const { BrevoEmailAdapter } = await import("./brevo-adapter");
    return new BrevoEmailAdapter(key);
  }
  const { MockEmailAdapter } = await import("./mock-adapter");
  return new MockEmailAdapter();
}
