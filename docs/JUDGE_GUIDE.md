# Judge guide (one minute)

Live app: **[TODO: live app URL after the team deploys]**. Locally: `npm install && npm run dev`, then use http://localhost:3000.

## 0. The opening (10 seconds)

Open the home page. You see a cemetery gate and an **Explore** button. Select it: the gate opens with sound for about two seconds and the page content appears over a still frame of the graveyard. That frame stays behind `/create` and `/demo`. When you publish a card, the rest of the video plays and ends on a mausoleum before the link appears. **Skip** and **Sound on / Sound off** are always shown.

## 1. The seeded demo (20 seconds)

1. Open **`/demo`**. You see a sealed letter "For Sam, sealed by Alex". The page gives no warning about what comes next.
2. Select **Open Letter**. A cheerful anniversary greeting plays with "Happy 5th anniversary, Sam!" over it. Select **Sound On** for the full effect.
3. Near the end, the mood shifts: the edges darken, blood slowly drips from the top, and the text bleeds red. Then the jumpscare cuts in.
4. The final card shows the real message and **Prank someone else**. It stays until you leave. Reload and you get a fresh sealed letter.

**Skip to Message** jumps straight to the final card at any time.

## 2. Make your own card (30 seconds)

1. Open **`/create`** (or select Prank someone else).
2. Type a name, pick **Anniversary**. The opening text and final message fill in, and you can edit them.
3. Under **Style**, drag the text on the video, or focus it and press the arrow keys. **Customize** changes the font, size and color for each text.
4. Optional: under **Clips**, choose **Upload my own** for either slot (MP4 or WebM, up to 25 MB, 30 s total). The upload is checked and its sound is measured. An over-loud clip is turned down, and the card shows by how much.
5. Select **Preview jumpscare** or **Full preview**. Previews are private and send nothing.
6. Select **Seal & publish**.

## 3. Both sharing options

- **Copy Link** copies a private link like `/c/AOkWSo1KPK5Nef2Fe1XVHQ`. Open it in a private window to see the recipient view.
- **Send by Email** sends one short invitation. If the deployment has no Brevo key, the message goes to a clearly labeled **local mock mailbox** (`/dev/mailbox`, development only) and the app says no real email was sent. Real email status: see [TEST_REPORT.md](TEST_REPORT.md).

Links expire exactly 7 days after publishing ("This surprise has expired"). The demo never expires.

## 4. Kiro evidence

| Look at | Shows |
|---|---|
| [`.kiro/specs/wish-and-dread/`](../.kiro/specs/wish-and-dread/) | 28 numbered requirements, design with Mermaid diagrams, task checklist linked to requirement IDs |
| [`.kiro/steering/`](../.kiro/steering/) | Product, tech and structure rules, plus file-scoped rules for the media pipeline and player |
| [`.kiro/skills/`](../.kiro/skills/) | `wish-dread-media-qa` and `wish-dread-release-check` |
| [`.kiro/agents/qa-release-reviewer.md`](../.kiro/agents/qa-release-reviewer.md) | Read-only QA agent with scoped shell permissions |
| [`.kiro/hooks/`](../.kiro/hooks/) | Manifest check on save, Kiro artifact check after each spec task |
| [KIRO_USAGE.md](KIRO_USAGE.md) | What Kiro actually did, and one bug it helped catch |
