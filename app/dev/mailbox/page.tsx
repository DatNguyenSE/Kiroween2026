import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { mockMailbox } from "@/db/schema";
import { TopBar } from "@/components/TopBar";
import { isProduction } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Local mock mailbox | Wish & Dread", robots: { index: false } };

/** Development inbox for the mock email adapter. Not real email; off in production (Requirement 20.3). */
export default async function MailboxPage() {
  if (isProduction()) {
    return (
      <main id="main" className="center-page">
        <h1>Not available</h1>
      </main>
    );
  }
  const db = await getDb();
  const messages = await db.select().from(mockMailbox).orderBy(desc(mockMailbox.createdAt)).limit(30);
  return (
    <div className="shell">
      <TopBar />
      <main id="main">
        <div className="notice warn" role="note" data-testid="mock-label">
          <strong>Local mock mailbox, not real email.</strong> Messages below were stored on this machine by the mock adapter because
          BREVO_API_KEY is not set. Nobody received them.
        </div>
        <h1 style={{ fontFamily: "var(--font-letter)", fontWeight: 400 }}>Mock mailbox ({messages.length})</h1>
        {messages.length === 0 && <p>No messages yet. Publish a card and use Send by Email.</p>}
        {messages.map((m) => (
          <article key={m.id} className="panel mailbox-item" data-testid="mail-item">
            <p>
              <strong>To:</strong> {m.toEmail}
              <br />
              <strong>From:</strong> {m.fromEmail}
              <br />
              <strong>Subject:</strong> <span data-testid="mail-subject">{m.subject}</span>
              <br />
              <strong>Stored:</strong> {m.createdAt.toISOString()}
            </p>
            <details>
              <summary>Plain-text version</summary>
              <pre style={{ whiteSpace: "pre-wrap" }} data-testid="mail-text">
                {m.text}
              </pre>
            </details>
            <iframe title={`Email: ${m.subject}`} sandbox="" srcDoc={m.html} />
          </article>
        ))}
      </main>
    </div>
  );
}
