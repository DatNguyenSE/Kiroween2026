# Judge guide (one minute)

Live app: **[TODO: live app URL after the team deploys]**. Locally: `npm install && npm run dev`, then use http://localhost:3000. Turn your sound on: a card's sound starts when you select Open Letter.

## 1. Your letter (40 seconds)

1. Open **`/demo`**. It is a Christmas letter addressed "For the Kiroween judges", sealed by the Wish & Dread team. Nothing on the envelope says what comes next.
2. Select **Open Letter**. The letter rises from the envelope: "Merry Kiroween, judges!"
3. A gift appears. **Unwrap the gift**: drag across the paper, or click it, or press Enter.
4. The lid opens on darkness. Select **Look inside**.
5. Watch your words change, then the scare, the burn and the dark letter. The final card has our thank-you.

**Mute** and **Skip to Message** stay visible the whole time, including at the gift. Reload for a fresh sealed letter. The demo never expires.

## 2. The site's costume (20 seconds)

1. Open **`/`**. It looks like a plain white card maker with one spider in the corner.
2. **Pull the spider** down and let go (or click it, or focus it and press Enter). The page unmasks into its night costume, and "Create a card" becomes **Plan the scare**.
3. Select **Plan the scare** to see the haunted Creator: spider cursor, ink under the field you type in, a Ghost_Text line under the opening text, and **Seal & publish** that you press and hold.

## More, if you have time

- **A Wish card.** Reload `/`, select **Create a card**, pick Halloween and publish. Open the link: after the letter, knock 3 times and a little ghost says "Trick or treat!". The final card says **Make your own card**.
- **The other rituals.** Christmas: unwrap the gift. Halloween: knock 3 times ("Close the door" in Dread). Congrats and Something else: pull the party popper ("Pull it again" in Dread).
- **Sharing.** After publishing, **Copy Link** copies a private link like `/c/AOkWSo1KPK5Nef2Fe1XVHQ`. **Send by Email** sends one short invitation that hides the twist. Without a Brevo key the message goes to a labeled **local mock mailbox** (`/dev/mailbox`, development only). Real email status: see [TEST_REPORT.md](TEST_REPORT.md).
- Links expire exactly 7 days after publishing ("This surprise has expired").

## Kiro evidence

| Look at | Shows |
|---|---|
| [`.kiro/specs/wish-and-dread/`](../.kiro/specs/wish-and-dread/) | 44 numbered requirements (29 retired), design with Mermaid diagrams, task checklist linked to requirement IDs, and the shared agent contract `rituals-contract.md` |
| [`.kiro/steering/`](../.kiro/steering/) | Product, tech and structure rules, file-scoped rules for the media pipeline and the player, and the manual `lead-handoff` steering |
| [`.kiro/skills/`](../.kiro/skills/) | `wish-dread-media-qa` and `wish-dread-release-check` |
| [`.kiro/agents/`](../.kiro/agents/) | `qa-release-reviewer` (read-only QA) and `ui-costume-reviewer` (takes screenshots, reads them back, scores the UI) |
| [`.kiro/hooks/`](../.kiro/hooks/) | Manifest check on save, Kiro artifact check after each spec task |
| [KIRO_USAGE.md](KIRO_USAGE.md) | What Kiro did, the parallel agent waves, and what was configured or exercised |
