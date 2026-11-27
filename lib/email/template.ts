/**
 * Fixed English invitation (Requirement 19). Keeps the twist hidden, carries
 * no media, and names the sender only when the card is not anonymous.
 */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Header-safe single line: strips CR/LF and control characters. */
export function headerSafe(s: string): string {
  return s.replace(/[\r\n\u0000-\u001F\u007F]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

export function buildInvite(input: { senderName: string | null; link: string }): { subject: string; html: string; text: string } {
  const sender = input.senderName ? headerSafe(input.senderName) : "";
  const subject = sender ? `You have a surprise from ${sender}` : "You have a mystery letter";
  const fromLine = sender ? `${sender} sealed a letter for you.` : "Someone sealed a letter for you.";
  const link = input.link;
  const text = [
    subject,
    "",
    fromLine,
    "It is a personal greeting made with Wish & Dread. Open it when you have a quiet minute.",
    "",
    `Open your letter: ${link}`,
    "",
    "The letter stays available for 7 days.",
    "You received this because someone entered your address to send you a greeting. Wish & Dread does not add you to any list.",
  ].join("\n");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#1a0f0e;font-family:Arial,Helvetica,sans-serif;color:#2b1a14;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1a0f0e;padding:32px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#f3e6c8;border-radius:10px;border:2px solid #7a1414;">
<tr><td style="padding:32px 28px 8px 28px;text-align:center;">
<div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#7a1414;">Wish &amp; Dread</div>
<h1 style="margin:12px 0 0 0;font-family:Georgia,serif;font-size:26px;line-height:1.3;color:#2b1a14;">${escapeHtml(subject)}</h1>
</td></tr>
<tr><td style="padding:16px 28px;text-align:center;font-size:17px;line-height:1.6;">
<p style="margin:0 0 12px 0;">${escapeHtml(fromLine)}</p>
<p style="margin:0;">It is a personal greeting made with Wish &amp; Dread. Open it when you have a quiet minute.</p>
</td></tr>
<tr><td align="center" style="padding:12px 28px 28px 28px;">
<a href="${escapeHtml(link)}" style="display:inline-block;background:#7a1414;color:#fff7e6;text-decoration:none;font-size:18px;font-weight:bold;padding:14px 28px;border-radius:999px;">Open your letter</a>
<p style="margin:16px 0 0 0;font-size:13px;color:#5b463b;">Or paste this link into your browser:<br><span style="word-break:break-all;">${escapeHtml(link)}</span></p>
</td></tr>
<tr><td style="padding:0 28px 24px 28px;text-align:center;font-size:12px;color:#5b463b;line-height:1.5;">
The letter stays available for 7 days. You received this because someone entered your address to send you a greeting. Wish &amp; Dread does not add you to any list.
</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text };
}
