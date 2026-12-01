---
name: wish-dread-release-check
description: Release and submission check for Wish & Dread. Use before deploying, before judging, or before submitting to Devpost, to confirm the judge demo, expiration, real email status, asset licenses and the Devpost checklist.
---

# Wish & Dread release check

## 1. Automated checklist

```
npm run check:release
```

`scripts/release-check.ts` reports:

- the required docs and `LICENSE` exist;
- every bundled asset in `templates/manifest.json` and every font package has an entry in `docs/ATTRIBUTIONS.md`;
- `vercel.json` has the daily cleanup cron;
- `.env.example` lists every variable and has no values;
- which email mode this environment would use (mock or Brevo) and the demo switch value;
- the placeholders still open in `docs/DEVPOST.md` (live app, GitHub, YouTube URLs).

Placeholders are expected until the team posts publicly. Report them, do not invent URLs.

## 2. Expiration and the demo

```
npx vitest run tests/cards.test.ts tests/cleanup.test.ts tests/demo.test.ts
npx playwright test e2e/expiry.spec.ts --project=chromium-desktop
```

Confirms: expiry at exactly publish + 7 days, media refused after expiry, cleanup deletes uploads but not templates, the demo ignores the 7-day rule. The `DEMO_ENABLED=false` switch is covered by `tests/demo.test.ts`. The production check is in `docs/TEST_REPORT.md`.

## 3. Deployed app (needs the live URL)

1. Open `<live>/demo` (the Christmas letter to the judges), Open Letter, unwrap the gift, choose "Look inside", and play through to the final card.
2. Create a card at `<live>/create`, publish, open the link in a private window.
3. Send by Email to the team's authorized test inbox. Real email is verified only when that message arrives. Record the date in `docs/TEST_REPORT.md`.
4. Supabase dashboard: the project is active, not paused.

## 4. Devpost checklist

Use `docs/DEVPOST.md` and `docs/DEMO_SCRIPT.md`: category Costume Contest, public GitHub repo with `.kiro/` tracked, public YouTube video under 3 minutes, live app URL, Kiro usage section based on `docs/KIRO_USAGE.md`. Posting and submitting need the team's authorization.
