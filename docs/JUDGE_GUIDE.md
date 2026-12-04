# Judge guide (one minute)

Live app: **[TODO: live app URL after the team deploys]**. Locally: `npm install && npm run dev`, then use http://localhost:3000. Turn your sound on: a card's sound starts when you touch the card on the table.

## 1. Your letter (about a minute)

1. Open **`/demo`**. It is a Halloween box addressed "For the Kiroween judges", from the Wish & Dread team. It sits on a dark table lit by two candles. Nothing on it says what comes next.
2. Touch the card, then select **Open the box**. The lid jolts but stays shut, a lock clicks and the room grows gloomy.
3. The box needs a key. Select **Summon the demon**. A spirit board appears with two hints on the wall: "Do not trust the devil." and "The opposite of a lie is the truth."
4. The planchette moves by itself and spells the secret word **backwards**. The word is KIRO, so the demon spells O, R, I, K.
5. Enter the word on the board. If you type what the demon spelled, you fall into the trap: a head stares, then a severed hand bursts out of the box and slams the screen. The only button is **Try again**.
6. Enter the true word (KIRO) to unlock the key dialog and open the box. A handwritten letter with our thank-you covers the box, then the head and the hand come anyway. The only link is **Prank someone else**.

Dread has no Skip, by design. **Mute** stays visible except during the hand's final leap. Reload for a fresh box. The demo never expires.

## 2. The site's costume (20 seconds)

1. Open **`/`**. It looks like a plain white card maker with one spider in the corner.
2. **Pull the spider** down and let go (or click it, or focus it and press Enter). The page unmasks into its night costume, and "Create a card" becomes **Plan the scare**.
3. Select **Plan the scare** to see the haunted Creator: spider cursor, ink under the field you type in, a Ghost_Text line under the opening text, and **Seal & publish** that you press and hold.

## More, if you have time

- **A Wish card.** Reload `/`, select **Create a card**, pick Halloween and publish. Open the link, touch the card and select **Open the gift**. A cheerful sound, then 3, 2, 1 while the room darkens, then one boom and a handwritten letter jumps out. The only button is **Make your own card**.
- **One box per occasion.** Christmas is dark walnut, Halloween is black ebony with pumpkins, and Congrats and Something else are light oak with a laurel wreath. The Wish and Dread boxes look identical.
- **Sharing.** After publishing, **Copy Link** copies a private link like `/c/AOkWSo1KPK5Nef2Fe1XVHQ`. **Send by Email** sends one short invitation that hides the twist. Without a Brevo key the message goes to a labeled **local mock mailbox** (`/dev/mailbox`, development only). Real email status: see [TEST_REPORT.md](TEST_REPORT.md).
- Links expire exactly 7 days after publishing ("This surprise has expired").

## Kiro evidence

| Look at | Shows |
|---|---|
| [`.kiro/specs/wish-and-dread/`](../.kiro/specs/wish-and-dread/) | More than 50 numbered requirements (29 retired), design with Mermaid diagrams, task checklist linked to requirement IDs, and the shared agent contract `rituals-contract.md` |
| [`.kiro/steering/`](../.kiro/steering/) | Product, tech and structure rules, file-scoped rules for the media pipeline and the player, and the manual `lead-handoff` steering |
| [`.kiro/skills/`](../.kiro/skills/) | `wish-dread-media-qa` and `wish-dread-release-check` |
| [`.kiro/agents/`](../.kiro/agents/) | `qa-release-reviewer` (read-only QA) and `ui-costume-reviewer` (takes screenshots, reads them back, scores the UI) |
| [`.kiro/hooks/`](../.kiro/hooks/) | Manifest check on save, Kiro artifact check after each spec task |
| [KIRO_USAGE.md](KIRO_USAGE.md) | What Kiro did, the parallel agent waves, and what was configured or exercised |
